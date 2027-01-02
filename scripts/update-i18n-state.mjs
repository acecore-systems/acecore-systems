import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createTranslationState } from "./pending-insights.mjs";
import { deferredSourceOverrides } from "./openai-translation-batch.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const statePath = join(root, "src/i18n/translation-state.json");
const previous = JSON.parse(readFileSync(statePath, "utf8"));
const deferred = JSON.parse(process.env.DEFERRED_INSIGHTS || "[]");
const state = createTranslationState(
  root,
  previous,
  deferredSourceOverrides(previous, deferred),
);
writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
console.log(`Updated translation state: ${state.sourceHash}`);
