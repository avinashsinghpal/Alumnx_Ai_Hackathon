import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { getEnv } from "../config/env.js";

export const ALLOWED_MCP_TOOLS = new Set(["search_jobs_by_resume", "search_jobs_by_keyword"]);
export const BLOCKED_MCP_TOOLS = new Set(["post_job"]);

export function assertAllowedMcpTool(toolName) {
  if (BLOCKED_MCP_TOOLS.has(toolName) || !ALLOWED_MCP_TOOLS.has(toolName)) {
    const err = new Error(`MCP tool "${toolName}" is blocked by policy.`);
    err.statusCode = 403;
    throw err;
  }
}

function buildArgsForTool(toolSchema, { profile, keyword }) {
  const props = toolSchema?.inputSchema?.properties || {};
  const args = {};
  const skillsText = (profile?.skills || []).join(", ");
  const summaryText = [
    profile?.seniority || "",
    profile?.experienceYears ? `${profile.experienceYears} years experience` : "",
    skillsText,
    profile?.experienceSummary || "",
  ]
    .filter(Boolean)
    .join(". ");

  for (const key of Object.keys(props)) {
    const lower = key.toLowerCase();
    const propType = props[key]?.type;
    if (lower.includes("skill") && propType === "array") {
      args[key] = profile?.skills || [];
    } else if (lower.includes("resume") || lower.includes("profile") || lower.includes("summary")) {
      args[key] = summaryText || skillsText;
    } else if (lower.includes("keyword") || lower.includes("query") || lower === "q") {
      args[key] = keyword || (profile?.skills || []).slice(0, 4).join(" ") || "AI Engineer";
    } else if (lower.includes("seniority") || lower.includes("level")) {
      args[key] = profile?.seniority || "";
    } else if (lower.includes("experience") && propType === "number") {
      args[key] = profile?.experienceYears || 0;
    } else if (lower.includes("limit") && propType === "number") {
      args[key] = 10;
    }
  }

  return args;
}

function extractJobsFromToolResult(result) {
  const items = [];
  const contents = result?.content || [];
  for (const block of contents) {
    if (block?.type === "text" && block.text) {
      try {
        const parsed = JSON.parse(block.text);
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.jobs)
            ? parsed.jobs
            : Array.isArray(parsed.results)
              ? parsed.results
              : [];
        for (const item of list) {
          if (item && typeof item === "object") {
            items.push(item);
          }
        }
      } catch {
        // Ignore non-JSON text blocks
      }
    }
  }

  return items
    .map((raw) => {
      const url = raw.url || raw.link || raw.applyUrl || raw.jobUrl || "";
      const title = raw.title || raw.role || raw.jobTitle || "";
      if (!url || !title) return null;
      return {
        title: String(title).trim(),
        company: String(raw.company || raw.companyName || raw.organization || "").trim(),
        location: String(raw.location || raw.city || "").trim(),
        url: String(url).trim(),
        description: String(raw.description || raw.summary || raw.requirements || "").trim(),
      };
    })
    .filter(Boolean);
}

export function deduplicateJobs(jobs) {
  const seenUrls = new Set();
  const seenTitleCompany = new Set();
  const unique = [];

  for (const job of jobs) {
    const normUrl = (job.url || "").toLowerCase().replace(/\/+$/, "");
    const normKey = `${(job.title || "").toLowerCase()}::${(job.company || "").toLowerCase()}`;
    if (!normUrl || seenUrls.has(normUrl) || seenTitleCompany.has(normKey)) {
      continue;
    }
    seenUrls.add(normUrl);
    seenTitleCompany.add(normKey);
    unique.push(job);
  }

  return unique;
}

export function scoreJobsAgainstProfile(jobs, profile) {
  const candidateSkills = (profile?.skills || []).map((s) => s.toLowerCase()).filter(Boolean);
  const candidateSeniority = (profile?.seniority || "").toLowerCase();
  const candidateYears = Number(profile?.experienceYears || 0);

  return jobs
    .map((job) => {
      const haystack = `${job.title} ${job.company} ${job.description}`.toLowerCase();

      let matchedSkills = 0;
      for (const skill of candidateSkills) {
        if (haystack.includes(skill)) {
          matchedSkills += 1;
        }
      }
      const skillScore =
        candidateSkills.length > 0
          ? Math.round((matchedSkills / Math.min(candidateSkills.length, 8)) * 70)
          : 35;

      let expScore = 15;
      if (candidateSeniority && haystack.includes(candidateSeniority)) {
        expScore += 15;
      } else if (candidateYears >= 4 && (haystack.includes("senior") || haystack.includes("lead"))) {
        expScore += 12;
      } else if (candidateYears > 0 && candidateYears < 3 && (haystack.includes("junior") || haystack.includes("associate") || haystack.includes("intern"))) {
        expScore += 12;
      }

      const fitScore = Math.max(5, Math.min(100, skillScore + expScore));
      return { ...job, fitScore };
    })
    .sort((a, b) => b.fitScore - a.fitScore);
}

async function withMcpClient(fn) {
  const env = getEnv();
  if (!env.alumnxMcpUrl) {
    const err = new Error("Jobs portal integration is not configured.");
    err.statusCode = 503;
    throw err;
  }

  const endpoint = new URL(env.alumnxMcpUrl);
  const client = new Client({ name: "alumnx-ai-assistant", version: "1.0.0" });

  let transport;
  try {
    transport = new StreamableHTTPClientTransport(endpoint);
    await client.connect(transport);
  } catch {
    transport = new SSEClientTransport(endpoint);
    await client.connect(transport);
  }

  try {
    return await fn(client);
  } finally {
    await client.close().catch(() => {});
  }
}

export async function searchJobsViaMcp(profile) {
  return withMcpClient(async (client) => {
    const { tools } = await client.listTools();
    const discovered = new Map((tools || []).map((t) => [t.name, t]));

    const collected = [];

    if (discovered.has("search_jobs_by_resume")) {
      assertAllowedMcpTool("search_jobs_by_resume");
      const args = buildArgsForTool(discovered.get("search_jobs_by_resume"), { profile });
      const res = await client.callTool({ name: "search_jobs_by_resume", arguments: args });
      collected.push(...extractJobsFromToolResult(res));
    }

    if (discovered.has("search_jobs_by_keyword")) {
      assertAllowedMcpTool("search_jobs_by_keyword");
      const topKeywords = (profile?.skills || []).slice(0, 3).join(" ") || "AI Engineer";
      const args = buildArgsForTool(discovered.get("search_jobs_by_keyword"), {
        profile,
        keyword: topKeywords,
      });
      const res = await client.callTool({ name: "search_jobs_by_keyword", arguments: args });
      collected.push(...extractJobsFromToolResult(res));
    }

    const deduped = deduplicateJobs(collected);
    const scored = scoreJobsAgainstProfile(deduped, profile);
    return scored.slice(0, 5);
  });
}
