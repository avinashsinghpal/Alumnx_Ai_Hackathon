"use client";

import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";

export function MarkdownMessage({ content }) {
  return (
    <div className="prose prose-invert prose-sm max-w-none break-words prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-a:text-blue-400">
      <ReactMarkdown rehypePlugins={[rehypeSanitize]}>{content || ""}</ReactMarkdown>
    </div>
  );
}
