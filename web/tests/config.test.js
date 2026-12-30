import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import nextConfig from "../next.config.mjs";

test("nextConfig rewrites /api/:path* to backend URL", async () => {
  const rewrites = await nextConfig.rewrites();
  assert.ok(Array.isArray(rewrites));
  assert.equal(rewrites[0].source, "/api/:path*");
  assert.ok(rewrites[0].destination.endsWith("/api/:path*"));
});

test("web/src contains only JavaScript files (.js/.jsx) and no .ts/.tsx files", () => {
  const srcDir = path.resolve(process.cwd(), "src");
  const badFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
        badFiles.push(full);
      }
    }
  }
  walk(srcDir);
  assert.deepEqual(badFiles, []);
});
