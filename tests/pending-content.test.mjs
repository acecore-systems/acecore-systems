import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  applyBatchTranslations,
  createStructuredRequest,
} from "../scripts/openai-translation-batch.mjs";
import {
  calculateTranslationSourceHash,
  structuredTranslationTargets,
  translatedLocales,
} from "../scripts/i18n-source-hash.mjs";
import { createTranslationState } from "../scripts/pending-insights.mjs";
import { hashText } from "../scripts/stage-seo-translation.mjs";
import {
  calculateContentNodeHash,
  createPendingContentState,
  getPendingContentSourcePaths,
  readStructuredSourceTree,
  validatePendingContent,
} from "../scripts/pending-content.mjs";
import {
  contentReleases,
  getAvailableContentRouteLocales,
  getContentNode,
  isContentUnavailable,
} from "../src/lib/pending-content.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const readJson = (base, path) =>
  JSON.parse(readFileSync(join(base, path), "utf8"));
const writeJson = (base, path, value) =>
  writeFileSync(join(base, path), `${JSON.stringify(value, null, 2)}\n`);
const locales = ["ja", ...translatedLocales];
const sourceTree = readStructuredSourceTree(root);
const state = {
  sourceHash: calculateTranslationSourceHash(root),
  locales: translatedLocales,
  pendingContent: Object.fromEntries(
    contentReleases.website.paths.map((pointer) => [
      pointer,
      {
        sourceHash: calculateContentNodeHash(
          getContentNode(sourceTree, pointer),
        ),
        locales: [...translatedLocales],
      },
    ]),
  ),
};
const websitePointer = "/serviceDetails/website";
const fixture = () => {
  const target = mkdtempSync(join(tmpdir(), "systems-pending-content-"));
  for (const path of ["src/data", "src/i18n/content", "src/content/insights"])
    cpSync(join(root, path), join(target, path), { recursive: true });
  // Start from an untranslated fixture even after the real Batch has completed.
  // The CI contract must stay valid for the eventual translation PR too.
  for (const locale of translatedLocales) {
    const path = `src/i18n/content/${locale}.json`;
    const overlay = readJson(target, path);
    for (const pointer of [...contentReleases.website.paths].sort((a, b) =>
      b.localeCompare(a, "en", { numeric: true }),
    )) {
      const segments = pointer.slice(1).split("/");
      const key = segments.pop();
      const parent = getContentNode(overlay, `/${segments.join("/")}`);
      if (Array.isArray(parent) && Number(key) < parent.length)
        parent.splice(Number(key), 1);
      else if (parent && typeof parent === "object") delete parent[key];
    }
    writeJson(target, path, overlay);
  }
  return target;
};
const removeFixture = (target) => {
  assert.equal(dirname(target), tmpdir());
  rmSync(target, { recursive: true, force: true });
};

// Mock translation transport only; fixtures never leave this process or alter live overlays.
function collectFixture(target, current, locale, sourcePaths) {
  const sourceHash = calculateTranslationSourceHash(target);
  const sources = new Map(
    sourcePaths.map((path) => [path, readJson(target, path)]),
  );
  const output = sourcePaths.map((sourcePath) => {
    const request = createStructuredRequest(
      { version: 1, kind: "content", locale, sourcePath, sourceHash },
      sources.get(sourcePath),
    );
    const entries = JSON.parse(request.body.input).entries;
    return {
      custom_id: request.custom_id,
      response: {
        status_code: 200,
        body: {
          output_text: JSON.stringify({
            translations: entries.map((entry) => ({
              id: entry.id,
              text: entry.source.replace(
                /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}々〆〤]+/gu,
                "Translation",
              ),
            })),
          }),
        },
      },
    };
  });
  applyBatchTranslations(output, sourceHash, {
    getSourceValue: (path) => sources.get(path),
    readFile: (path) => readFileSync(join(target, path), "utf8"),
    writeFile: (path, value) => {
      writeFileSync(join(target, path), value);
      return true;
    },
  });
  return createTranslationState(target, current);
}

test("明示した追加pathだけが、現在のsource hashと翻訳欠落に一致している", () => {
  const target = fixture();
  try {
    assert.equal(validatePendingContent(target, state), state.pendingContent);
  } finally {
    removeFixture(target);
  }
  const source = readStructuredSourceTree(root);
  assert.deepEqual(
    Object.keys(state.pendingContent).sort(),
    [...contentReleases.website.paths].sort(),
  );
  for (const [pointer, pending] of Object.entries(state.pendingContent)) {
    assert.equal(
      calculateContentNodeHash(getContentNode(source, pointer)),
      pending.sourceHash,
    );
    assert.deepEqual(pending.locales, translatedLocales);
  }
  assert.deepEqual(getPendingContentSourcePaths(state), [
    "src/data/contact.json",
    "src/data/home.json",
    "src/data/pricing.json",
    "src/data/service-details/website.json",
    "src/data/services.json",
  ]);
  assert.deepEqual(
    structuredTranslationTargets.get("src/data/service-details/website.json"),
    ["serviceDetails", "website"],
  );
});

test("未知path、古いhash、不正locale、型違い、部分翻訳は待機解除を通らない", () => {
  const target = fixture();
  try {
    for (const pending of [
      { sourceHash: "0".repeat(64), locales: ["en"] },
      { ...state.pendingContent[websitePointer], locales: ["ja"] },
      { ...state.pendingContent[websitePointer], locales: ["en", "en"] },
      { ...state.pendingContent[websitePointer], locales: [] },
      { ...state.pendingContent[websitePointer], extra: true },
    ])
      assert.throws(() =>
        validatePendingContent(target, {
          pendingContent: { [websitePointer]: pending },
        }),
      );
    assert.throws(
      () =>
        validatePendingContent(target, {
          pendingContent: {
            "/pricing/items/0": state.pendingContent[websitePointer],
          },
        }),
      /unknown pending content path/u,
    );
    const sourcePath = "src/data/service-details/website.json";
    writeJson(target, sourcePath, "wrong type");
    assert.throws(
      () => validatePendingContent(target, state),
      /pending source must be an object/u,
    );
    cpSync(join(root, sourcePath), join(target, sourcePath));
    for (const partial of [{ title: "Homepage" }, [], "Homepage"]) {
      const overlay = readJson(target, "src/i18n/content/en.json");
      overlay.serviceDetails.website = partial;
      writeJson(target, "src/i18n/content/en.json", overlay);
      assert.throws(
        () => validatePendingContent(target, state),
        /exists but is still declared pending/u,
      );
      assert.throws(
        () => createPendingContentState(target, state),
        /partial or has an invalid type/u,
      );
    }
  } finally {
    removeFixture(target);
  }
});

test("翻訳待ちの日本語を改訂したら古いhashを拒否し、状態更新後も未翻訳を公開しない", () => {
  const target = fixture();
  try {
    const path = "src/data/service-details/website.json";
    const website = readJson(target, path);
    website.heroLead += " 改訂した文章。";
    writeJson(target, path, website);
    assert.throws(
      () => validatePendingContent(target, state),
      /pending sourceHash is stale/u,
    );
    const next = createTranslationState(target, state);
    validatePendingContent(target, next);
    assert.notEqual(
      next.pendingContent[websitePointer].sourceHash,
      state.pendingContent[websitePointer].sourceHash,
    );
    assert.deepEqual(
      next.pendingContent[websitePointer].locales,
      translatedLocales,
    );
    assert.deepEqual(
      getAvailableContentRouteLocales(
        "/services/website/",
        locales,
        next.pendingContent,
      ),
      ["ja"],
    );
  } finally {
    removeFixture(target);
  }
});

test("Batchの模擬収集からpending解除まで進み、関連項目が揃った言語だけrouteが有効になる", () => {
  const target = fixture();
  try {
    let current = structuredClone(state);
    const allSources = getPendingContentSourcePaths(current);
    assert.deepEqual(
      getAvailableContentRouteLocales(
        "/services/website/",
        locales,
        current.pendingContent,
      ),
      ["ja"],
    );
    current = collectFixture(target, current, "en", ["src/data/services.json"]);
    assert.equal(
      current.pendingContent["/services/entryPoints/2"].locales.includes("en"),
      false,
    );
    assert.equal(
      isContentUnavailable(
        "/services/entryPoints/2",
        "en",
        current.pendingContent,
      ),
      true,
    );
    assert.deepEqual(
      getAvailableContentRouteLocales(
        "/services/website/",
        locales,
        current.pendingContent,
      ),
      ["ja"],
    );
    for (const locale of translatedLocales) {
      current = collectFixture(target, current, locale, allSources);
      validatePendingContent(target, current);
      assert.equal(
        getAvailableContentRouteLocales(
          "/services/website/",
          locales,
          current.pendingContent,
        ).includes(locale),
        true,
      );
      assert.equal(
        isContentUnavailable(
          "/pricing/items/27",
          locale,
          current.pendingContent,
        ),
        false,
      );
    }
    assert.equal(current.pendingContent, undefined);
    assert.equal(current.sourceHash, calculateTranslationSourceHash(target));
    assert.deepEqual(
      getAvailableContentRouteLocales(
        "/services/website/",
        locales,
        current.pendingContent,
      ),
      locales,
    );
  } finally {
    removeFixture(target);
  }
});

test("翻訳待ちの料金は末尾の連続したwebsite項目に限られ、既存の料金の相対順と英語訳の対応が保たれる", () => {
  const tree = readStructuredSourceTree(root);
  const pricingItems = tree.pricing.items;
  const keys = pricingItems.map((item) => item.key);
  const pricingPrefix = "/pricing/items/";
  const pricingIndexes = (paths) =>
    paths
      .filter((pointer) => pointer.startsWith(pricingPrefix))
      .map((pointer) => Number(pointer.slice(pricingPrefix.length)))
      .sort((a, b) => a - b);
  const releaseIndexes = pricingIndexes(contentReleases.website.paths);
  const allReleaseIndexes = pricingIndexes(
    Object.values(contentReleases).flatMap((release) => release.paths),
  );
  const firstRelease = allReleaseIndexes[0];
  // The pending ranges of all releases together must be one contiguous tail, so only the prefix before it can stay aligned with overlays.
  assert.deepEqual(
    allReleaseIndexes,
    pricingItems.slice(firstRelease).map((_, offset) => firstRelease + offset),
  );
  // The website release is exactly the website-track pricing items.
  assert.deepEqual(
    pricingItems.flatMap((item, index) =>
      item.track === "website" ? [index] : [],
    ),
    releaseIndexes,
  );
  // Existing items are located by their stable keys and keep their relative order.
  const securityIndexes = [
    "security-pre-release-review",
    "security-web-api-assessment",
    "security-remediation",
    "security-ongoing-support",
  ].map((key) => keys.indexOf(key));
  assert.equal(
    securityIndexes.every((index) => index >= 0 && index < firstRelease),
    true,
  );
  assert.deepEqual(
    securityIndexes,
    [...securityIndexes].sort((a, b) => a - b),
  );
  assert.equal(keys[0], "it-advisor-light");
  assert.equal(pricingItems[0].price, "月額3,000円");
  const en = readJson(root, "src/i18n/content/en.json");
  assert.match(
    en.pricing.items[keys.indexOf("it-advisor-light")].label,
    /IT Advisory/iu,
  );
  assert.equal(tree.services.entryPoints[0].id, "development");
  assert.equal(tree.services.entryPoints[1].id, "it-advisor");
  assert.equal(tree.services.services[7].id, "security");
  assert.equal(tree.services.services[8].id, "website");
  assert.equal(
    isContentUnavailable("/pricing/items/35", "en", state.pendingContent),
    true,
  );
  assert.equal(
    isContentUnavailable(
      `${pricingPrefix}${firstRelease - 1}`,
      "en",
      state.pendingContent,
    ),
    false,
  );
  assert.equal(
    isContentUnavailable("/pricing/items/0", "en", state.pendingContent),
    false,
  );

  const target = fixture();
  try {
    const enOverlay = readJson(target, "src/i18n/content/en.json");
    assert.equal(enOverlay.services.entryPoints.length, 2);
    assert.equal(enOverlay.contact.faqs.length, 3);
    // Self-contained overlay: one entry for each item before the pending release, and none for the release itself.
    enOverlay.pricing.items = pricingItems
      .slice(0, firstRelease)
      .map(({ label, price, note }) => ({ label, price, note }));
    writeJson(target, "src/i18n/content/en.json", enOverlay);
    assert.equal(enOverlay.pricing.items.length, firstRelease);
    assert.equal(validatePendingContent(target, state), state.pendingContent);
  } finally {
    removeFixture(target);
  }
});

test("未更新の既存SEO翻訳は翻訳状態ハッシュでも旧原文を使う", () => {
  const target = fixture();
  try {
    const slug = "astro-i18n-blog-translation";
    const source = `src/content/insights/${slug}.md`;
    const previous = readFileSync(join(target, source), "utf8");
    const current = previous + "\nUpdated SEO source.\n";
    writeFileSync(join(target, source), current);
    const translations = Object.fromEntries(
      translatedLocales.map((locale) => [
        locale,
        hashText(
          readFileSync(
            join(target, `src/content/insights/${locale}/${slug}.md`),
            "utf8",
          ),
        ),
      ]),
    );
    writeJson(target, "src/i18n/pending-seo-revisions.json", {
      version: 1,
      revisions: {
        [source]: {
          previousSource: previous,
          previousSourceHash: hashText(previous),
          sourceHash: hashText(current),
          translations,
        },
      },
    });
    const previousState = { pendingInsights: {} };
    const overrides = new Map([[source, previous]]);
    assert.equal(
      createTranslationState(target, previousState).sourceHash,
      calculateTranslationSourceHash(target, { sourceOverrides: overrides }),
    );
    assert.notEqual(
      createTranslationState(target, previousState).sourceHash,
      calculateTranslationSourceHash(target),
    );
    const en = join(target, `src/content/insights/en/${slug}.md`);
    writeFileSync(en, readFileSync(en, "utf8") + "\nTranslated revision.\n");
    assert.equal(
      createTranslationState(target, previousState).sourceHash,
      calculateTranslationSourceHash(target),
    );
  } finally {
    removeFixture(target);
  }
});

test("スマホアプリ開発の追加は料金と詳細を同じ公開単位として、既存訳を保ったまま翻訳完了まで他言語に出さない", () => {
  const tree = readStructuredSourceTree(root);
  const pointers = contentReleases.mobileApp.paths;
  assert.deepEqual(
    pointers.map(
      (pointer) =>
        getContentNode(tree, pointer)?.key ?? getContentNode(tree, pointer)?.id,
    ),
    ["mobile-app", "mobile-app"],
  );
  const declared = readJson(root, "src/i18n/translation-state.json");
  const pending = Object.fromEntries(
    pointers.map((pointer) => [pointer, declared.pendingContent[pointer]]),
  );
  for (const pointer of pointers) {
    assert.equal(
      pending[pointer].sourceHash,
      calculateContentNodeHash(getContentNode(tree, pointer)),
    );
    for (const locale of translatedLocales)
      assert.equal(isContentUnavailable(pointer, locale, pending), true);
    assert.equal(isContentUnavailable(pointer, "ja", pending), false);
  }
  // The new items are appended after existing ones, so existing overlays keep their positions.
  assert.equal(tree.pricing.items.at(-1).key, "mobile-app");
  assert.equal(
    tree.serviceDetails.development.offerings.at(-1).id,
    "mobile-app",
  );
  // A release without a route hides only its own nodes, never a page.
  assert.deepEqual(
    getAvailableContentRouteLocales("/services/development/", locales, pending),
    locales,
  );
});
