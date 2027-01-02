import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { build } from "astro";
import { buildSearchCorpus } from "./build-search-corpus.mjs";
import { plan, stage, validate } from "./series-release.mjs";
import { validateCorpus } from "./sync-vectorize.mjs";

// Use the same drafts, route generation and chunking as the real daily release.
// Only the private copy receives unpublished articles. No sync or Git operation.
validate(plan);
const remaining = plan.items.filter(
  (item) => !existsSync(`src/content/insights/${item.slug}.md`),
);
if (remaining.length) {
  const root = process.cwd();
  const scratch = mkdtempSync(join(root, ".series-capacity-"));
  try {
    for (const file of [
      "src",
      "config",
      "editorial/technical-series",
      "astro.config.mjs",
      "package.json",
      "tsconfig.json",
    ]) {
      cpSync(join(root, file), join(scratch, file), { recursive: true });
    }
    process.chdir(scratch);
    for (const item of remaining) await stage(item);
    await build({ root: scratch, logLevel: "error" });
    const corpus = await buildSearchCorpus({
      distDirectory: join(scratch, "dist"),
      outputPath: join(scratch, "corpus.json"),
    });
    validateCorpus(corpus);
    const routes = new Set(corpus.vectors.map((v) => v.metadata.url));
    for (const item of remaining) {
      if (!routes.has(new URL(item.url).pathname)) {
        throw new Error(`検索用データに予約記事がありません ${item.slug}`);
      }
    }
    console.log(
      `予約${remaining.length}本を含む検索対象 ${corpus.sourcePageCount}/${corpus.limits.maxSourcePages}ページ、${corpus.vectorCount}/${corpus.limits.maxVectors}件`,
    );
  } finally {
    process.chdir(root);
    rmSync(scratch, { recursive: true });
  }
}
