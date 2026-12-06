import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  sourceDirectory,
  pendingPath,
  stageTranslation,
  translationBaseline,
  pendingSourceOverrides,
  hashText,
  loadPending,
} from "../scripts/stage-seo-translation.mjs";

import {
  calculateTranslationSourceHash,
  translatedLocales,
  translationSourcePaths,
} from "../scripts/i18n-source-hash.mjs";
import {
  canKeepPendingTranslations,
  createTranslationBaseline,
  pendingArticleRevisions,
} from "../scripts/translation-baseline.mjs";
import {
  assertPendingTranslationCoverage,
  createStructuredRequest,
  pendingTranslationSourcePaths,
} from "../scripts/openai-translation-batch.mjs";

test("Japanese revision preserves all translated bytes and leaves exact pending baselines until translation arrives", () => {
  const root = mkdtempSync(join(tmpdir(), "seo-pending-"));
  const source = sourceDirectory + "/example.md";
  const locales = ["en", "zh-cn", "es", "pt", "fr", "ko", "de", "ru"];
  const old = '---\ntitle: "Original"\n---\nOriginal body\n';
  const next = old + "\nNew supported reference.\n";
  const put = (path, value) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), value);
  };
  const git = (args) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  try {
    put(source, old);
    for (const locale of locales)
      put(
        sourceDirectory + "/" + locale + "/example.md",
        "Translated " + locale,
      );
    git(["init", "-q"]);
    git(["add", "."]);
    git([
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "fixture",
    ]);
    const base = git(["rev-parse", "HEAD"]);
    put(source, next);
    stageTranslation(root, source, base);
    const entry = loadPending(root)[source];
    assert.equal(entry.sourceHash, hashText(next));
    assert.equal(entry.previousSourceHash, hashText(old));
    assert.equal(pendingSourceOverrides(root).get(source), old);
    for (const locale of locales) {
      const translated = readFileSync(
        join(root, sourceDirectory, locale, "example.md"),
        "utf8",
      );
      assert.equal(translated, "Translated " + locale);
      assert.equal(translationBaseline(root, source, locale, translated), old);
    }
    assert.throws(() => stageTranslation(root, source, base), /still pending/);
    assert.throws(
      () => stageTranslation(root, source, "0".repeat(40)),
      /base commit/,
    );
    put(source, next + "Unstaged change");
    assert.throws(
      () => translationBaseline(root, source, "en", "Translated en"),
      /source changed/,
    );
    put(source, next);
    git(["add", "."]);
    git([
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "first Japanese-only PR",
    ]);
    const later = next + "\nAdditional correction.\n";
    put(source, later);
    stageTranslation(root, source, git(["rev-parse", "HEAD"]));
    assert.equal(loadPending(root)[source].sourceHash, hashText(later));
    assert.equal(pendingSourceOverrides(root).get(source), old);
    for (const locale of locales)
      put(
        sourceDirectory + "/" + locale + "/example.md",
        "New translation " + locale,
      );
    assert.equal(pendingSourceOverrides(root).size, 0);
    assert.equal(
      translationBaseline(root, source, "en", "New translation en"),
      later,
    );
    const invalid = JSON.parse(readFileSync(join(root, pendingPath), "utf8"));
    invalid.revisions[source].previousSource += "tampered";
    put(pendingPath, JSON.stringify(invalid));
    assert.throws(() => loadPending(root));
  } finally {
    assert.ok(root.startsWith(join(tmpdir(), "seo-pending-")));
    rmSync(root, { recursive: true, force: true });
  }
});

test("固定文言は旧訳を保持した更新だけを受け付け、先行改訂もBatchに含める", () => {
  const root = mkdtempSync(join(tmpdir(), "seo-pending-"));
  const put = (path, value) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), value);
  };
  const contactPath = "src/data/contact.json";
  const guidePath = "src/data/guide.json";
  const firstArticle = translationSourcePaths.find((path) =>
    path.startsWith(sourceDirectory + "/"),
  );
  try {
    for (const path of translationSourcePaths) {
      put(
        path,
        path.endsWith(".json")
          ? '{"headline":"元の文言"}'
          : "---\nlastUpdated: 2026-11-30\n---\nOld article",
      );
      if (path.startsWith(sourceDirectory + "/")) {
        for (const locale of translatedLocales)
          put(
            path.replace(/\/([^/]+)$/u, `/${locale}/$1`),
            `Existing ${locale}`,
          );
      }
    }
    for (const locale of translatedLocales)
      put(
        `src/i18n/content/${locale}.json`,
        JSON.stringify({
          contact: { headline: `Previous contact ${locale}` },
          guide: { headline: `Previous guide ${locale}` },
        }),
      );
    const sourceHash = calculateTranslationSourceHash(root);
    const state = {
      sourceHash,
      translationBaseline: createTranslationBaseline(
        root,
        sourceHash,
        {},
        new Map(),
      ),
    };
    assert.deepEqual(pendingTranslationSourcePaths(root, state), []);
    put(contactPath, '{"headline":"新しい固定文言"}');
    put(guidePath, '{"headline":"別の日本語改訂"}');
    assert.equal(canKeepPendingTranslations(root, state, new Map()), true);
    assert.deepEqual(pendingTranslationSourcePaths(root, state), [
      contactPath,
      guidePath,
    ]);

    const linesFor = (sourcePath) =>
      translatedLocales.map((locale) =>
        createStructuredRequest(
          { version: 1, kind: "content", locale, sourcePath, sourceHash },
          { headline: "翻訳対象" },
        ),
      );
    assert.throws(
      () =>
        assertPendingTranslationCoverage(linesFor(guidePath), [
          contactPath,
          guidePath,
        ]),
      /Pending source missing/,
    );
    assert.doesNotThrow(() =>
      assertPendingTranslationCoverage(
        [...linesFor(contactPath), ...linesFor(guidePath)],
        pendingTranslationSourcePaths(root, state),
      ),
    );

    put(
      firstArticle,
      "---\nlastUpdated: 2026-12-01\n---\nSource-only article edit",
    );
    const articleRevisions = pendingArticleRevisions(root, state, {});
    assert.equal(articleRevisions.get(firstArticle).lastUpdated, "2026-11-30");
    assert.equal(
      canKeepPendingTranslations(root, state, articleRevisions),
      true,
    );
    assert.ok(
      pendingTranslationSourcePaths(root, state).includes(firstArticle),
    );
    put(firstArticle.replace(/\/([^/]+)$/u, "/en/$1"), "Changed translation");
    assert.throws(
      () => pendingArticleRevisions(root, state, {}),
      /pending article translation changed/,
    );
    put(firstArticle.replace(/\/([^/]+)$/u, "/en/$1"), "Existing en");
    put(
      "src/i18n/content/en.json",
      '{"contact":{"headline":"Modified translation"},"guide":{"headline":"Previous guide en"}}',
    );
    assert.equal(
      canKeepPendingTranslations(root, state, articleRevisions),
      false,
    );
  } finally {
    assert.ok(root.startsWith(join(tmpdir(), "seo-pending-")));
    rmSync(root, { recursive: true, force: true });
  }
});
