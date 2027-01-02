import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contactFormCopy } from "../src/i18n/contact-form.ts";
import { ui } from "../src/i18n/ui.ts";
import {
  structuredTranslationTargets,
  translatedLocales,
  translationSourcePaths,
} from "./i18n-source-hash.mjs";

const interfaces = new Map([
  ["src/i18n/ui.ts", ui],
  ["src/i18n/contact-form.ts", contactFormCopy],
]);

const fixedPaths = [
  ...structuredTranslationTargets.keys(),
  ...interfaces.keys(),
].sort();
const hash = (value) => createHash("sha256").update(value).digest("hex");
const digest = /^[a-f0-9]{64}$/u;
const read = (root, path) => readFileSync(join(root, path), "utf8");

const insightDirectory = "src/content/insights";
const insightPaths = translationSourcePaths.filter((path) =>
  path.startsWith(`${insightDirectory}/`),
);
const normalized = (value) => value.replace(/\r\n/gu, "\n");

export function getArticleLastUpdated(markdown) {
  const frontmatter = markdown.split(/^---\s*$/mu)[1] ?? "";
  const field = frontmatter.match(/^lastUpdated:\s*(.*?)\s*$/mu)?.[1];
  return field?.replace(/^(['"])(.*)\1$/u, "$2") ?? null;
}

function articleTranslationHash(root, path) {
  const file = path.slice(insightDirectory.length + 1);
  return hash(
    JSON.stringify(
      translatedLocales.map((locale) =>
        normalized(read(root, `${insightDirectory}/${locale}/${file}`)),
      ),
    ),
  );
}

export function assertHeldArticleUnchanged(root, state, path) {
  const entry = readBaseline(state)?.insights[path];
  assert.ok(
    insightPaths.includes(path) && entry,
    "Missing held Insight baseline",
  );
  assert.notEqual(
    hash(normalized(read(root, path))),
    entry.source,
    "Expected a pending revision",
  );
  assert.equal(
    articleTranslationHash(root, path),
    entry.translations,
    "Held translations differ from their published baseline",
  );
  return entry.source;
}

function publishedInsightPaths(pendingInsights) {
  const excluded = new Set(
    Object.keys(pendingInsights).map(
      (slug) => `${insightDirectory}/${slug}.md`,
    ),
  );
  return insightPaths.filter((path) => !excluded.has(path));
}

function fixedSourceHash(root, path) {
  const definitions = interfaces.get(path);
  return hash(
    definitions ? JSON.stringify(definitions.ja) : normalized(read(root, path)),
  );
}

function readTranslations(root) {
  return translatedLocales.map((locale) =>
    JSON.parse(read(root, `src/i18n/content/${locale}.json`)),
  );
}

function fixedTranslationHash(path, overlays) {
  const definitions = interfaces.get(path);
  const keys = structuredTranslationTargets.get(path);
  return hash(
    JSON.stringify(
      definitions
        ? translatedLocales.map((locale) => definitions[locale])
        : overlays.map((overlay) =>
            keys.reduce((current, key) => current?.[key], overlay),
          ),
    ),
  );
}

export function createTranslationBaseline(
  root,
  sourceHash,
  pendingInsights,
  sourceOverrides,
) {
  const overlays = readTranslations(root);
  return {
    sourceHash,
    fixed: Object.fromEntries(
      fixedPaths.map((path) => [
        path,
        {
          source: fixedSourceHash(root, path),
          translations: fixedTranslationHash(path, overlays),
        },
      ]),
    ),
    insights: Object.fromEntries(
      publishedInsightPaths(pendingInsights).map((path) => {
        const original = sourceOverrides.get(path) ?? read(root, path);
        return [
          path,
          {
            source: hash(normalized(original)),
            translations: articleTranslationHash(root, path),
            lastUpdated: getArticleLastUpdated(original),
          },
        ];
      }),
    ),
  };
}

function readBaseline(state) {
  const baseline = state.translationBaseline;
  if (baseline) {
    assert.match(baseline.sourceHash, digest);
    assert.equal(
      baseline.sourceHash,
      state.sourceHash,
      "translation baseline differs from the published revision",
    );
  }
  return baseline;
}

export function pendingFixedRevisionPaths(root, state) {
  const baseline = readBaseline(state);
  if (!baseline) return [];
  assert.deepEqual(Object.keys(baseline.fixed).sort(), fixedPaths);
  return fixedPaths.filter((path) => {
    const entry = baseline.fixed[path];
    assert.match(entry.source, digest);
    assert.match(entry.translations, digest);
    return entry.source !== fixedSourceHash(root, path);
  });
}

export function pendingArticleRevisions(root, state, pendingInsights) {
  const entries = new Map();
  const baseline = readBaseline(state);
  if (!baseline) return entries;
  const published = publishedInsightPaths(pendingInsights);
  assert.deepEqual(Object.keys(baseline.insights).sort(), published);
  for (const path of published) {
    const entry = baseline.insights[path];
    assert.match(entry.source, digest);
    assert.match(entry.translations, digest);
    assert.ok(
      entry.lastUpdated === null || typeof entry.lastUpdated === "string",
    );
    const source = read(root, path);
    if (entry.source === hash(normalized(source))) continue;
    if (entry.lastUpdated) {
      const lastUpdated = getArticleLastUpdated(source);
      assert.ok(
        lastUpdated && Date.parse(lastUpdated) >= Date.parse(entry.lastUpdated),
        `${path}: original lastUpdated must not be removed or moved backwards`,
      );
    }
    assert.equal(
      articleTranslationHash(root, path),
      entry.translations,
      `${path}: pending article translation changed from its published baseline`,
    );
    entries.set(path, entry);
  }
  return entries;
}

// Existing shape and token checks still compare fixed translations with current source.
export function canKeepPendingTranslations(root, state, pendingArticles) {
  const fixed = pendingFixedRevisionPaths(root, state);
  if (!fixed.length) return pendingArticles.size > 0;
  const overlays = readTranslations(root);
  return fixed.every(
    (path) =>
      fixedTranslationHash(path, overlays) ===
      state.translationBaseline.fixed[path].translations,
  );
}
