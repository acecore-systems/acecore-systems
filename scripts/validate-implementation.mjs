import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

export function omissions(source) {
  const match = source
    .replaceAll("\r\n", "\n")
    .match(/^---\n([\s\S]+?)\n---\n([\s\S]+)$/);
  if (!match) return ["frontmatter"];
  const [, meta, body] = match;
  const blocks = [
    ...body.matchAll(/^```([\w+-]+)[^\n]*\n([\s\S]*?)^```[ \t]*$/gm),
  ].filter((m) => m[2].trim());
  const prose = body.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, "");
  const checks = [
    ["タイトル", /^title:\s*\S+/m.test(meta)],
    ["説明", /^description:\s*\S+/m.test(meta)],
    [
      "構成図",
      /^processFigure:/m.test(meta) &&
        (meta.match(/^\s+- title:/gm) || []).length >= 2,
    ],
    [
      "コード",
      blocks.some((m) => !["text", "mermaid", "plaintext"].includes(m[1])),
    ],
    [
      "実行コマンド",
      /`(?:node|python3?|npx|npm|cargo|swift|ruby|go|dotnet|java|php|bun|deno|bash|docker|uv|make)[ \t]+[^`\n]+`/i.test(
        prose,
      ),
    ],
    [
      "結果",
      /実行結果|検証結果|測定結果/.test(prose) &&
        blocks.some((m) => m[1] === "text"),
    ],
    ["確認日", /確認日[^\n]*\d{4}[-年]\d{1,2}[-月]\d{1,2}/.test(prose)],
    ["外部資料", /\[[^\]\n]+\]\(https:\/\/[^\s)]+\)/.test(prose)],
  ];
  return checks.filter(([, ok]) => !ok).map(([name]) => name);
}
export function validateImplementation(root) {
  const drafts = join(root, "editorial/technical-series");
  const published = join(root, "src/content/insights");
  const failures = [];
  let count = 0;
  for (const dir of [drafts, published]) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
      const source = readFileSync(join(dir, file), "utf8");
      if (
        dir === published &&
        !existsSync(join(drafts, file)) &&
        !/^articleKind:\s*["']?implementation["']?\s*$/m.test(
          source.split(/\r?\n---\r?\n/, 1)[0],
        )
      )
        continue;
      count++;
      const missing = omissions(source);
      if (missing.length) failures.push(file + " " + missing.join("、"));
    }
  }
  if (failures.length) throw new Error(failures.join("\n"));
  console.log("実装記事の形式確認 " + count + "件");
}
