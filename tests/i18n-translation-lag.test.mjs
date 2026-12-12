import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  createLagReporter,
  resolveLagMode,
} from "../scripts/i18n-translation-lag.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const defaultReason = "既定（main push・ローカル）";

const modeCases = [
  {
    name: "空の環境は厳格",
    env: {},
    expected: { relaxed: false, reason: defaultReason },
  },
  {
    name: "Cloudflare Pages の main は厳格",
    env: { CF_PAGES: "1", CF_PAGES_BRANCH: "main" },
    expected: {
      relaxed: false,
      reason: "Cloudflare Pages: 本番または翻訳ブランチ (main)",
    },
  },
  {
    name: "Cloudflare Pages の通常ブランチはプレビューとして緩和",
    env: { CF_PAGES: "1", CF_PAGES_BRANCH: "feature/seo" },
    expected: {
      relaxed: true,
      reason: "Cloudflare Pages: プレビュー (feature/seo)",
    },
  },
  {
    name: "Cloudflare Pages の translation/ ブランチは厳格",
    env: { CF_PAGES: "1", CF_PAGES_BRANCH: "translation/openai/x" },
    expected: {
      relaxed: false,
      reason: "Cloudflare Pages: 本番または翻訳ブランチ (translation/openai/x)",
    },
  },
  {
    name: "Cloudflare Pages でブランチ未設定は厳格",
    env: { CF_PAGES: "1" },
    expected: { relaxed: false, reason: "Cloudflare Pages: ブランチ名なし" },
  },
  {
    name: "GitHub pull_request の通常ブランチは緩和",
    env: { GITHUB_EVENT_NAME: "pull_request", GITHUB_HEAD_REF: "feature/seo" },
    expected: {
      relaxed: true,
      reason: "GitHub pull_request: 通常ブランチ (feature/seo)",
    },
  },
  {
    name: "GitHub pull_request の translation/ ブランチは厳格",
    env: {
      GITHUB_EVENT_NAME: "pull_request",
      GITHUB_HEAD_REF: "translation/openai/x",
    },
    expected: {
      relaxed: false,
      reason: "GitHub pull_request: 翻訳ブランチ (translation/openai/x)",
    },
  },
  {
    name: "GitHub pull_request で head ref 未設定は厳格",
    env: { GITHUB_EVENT_NAME: "pull_request" },
    expected: { relaxed: false, reason: "GitHub pull_request: head ref なし" },
  },
  {
    name: "push イベントは head ref があっても厳格",
    env: { GITHUB_EVENT_NAME: "push", GITHUB_HEAD_REF: "feature/seo" },
    expected: { relaxed: false, reason: defaultReason },
  },
  {
    name: "I18N_STRICT=1 は Cloudflare Pages のプレビューより優先",
    env: { I18N_STRICT: "1", CF_PAGES: "1", CF_PAGES_BRANCH: "feature/seo" },
    expected: { relaxed: false, reason: "I18N_STRICT=1" },
  },
  {
    name: "I18N_STRICT=1 は GitHub pull_request の通常ブランチより優先",
    env: {
      I18N_STRICT: "1",
      GITHUB_EVENT_NAME: "pull_request",
      GITHUB_HEAD_REF: "feature/seo",
    },
    expected: { relaxed: false, reason: "I18N_STRICT=1" },
  },
  {
    name: "I18N_STRICT=1 は I18N_ALLOW_TRANSLATION_LAG=1 より優先",
    env: { I18N_STRICT: "1", I18N_ALLOW_TRANSLATION_LAG: "1" },
    expected: { relaxed: false, reason: "I18N_STRICT=1" },
  },
  {
    name: "I18N_STRICT が 1 以外なら無視される",
    env: { I18N_STRICT: "0", CF_PAGES: "1", CF_PAGES_BRANCH: "feature/seo" },
    expected: {
      relaxed: true,
      reason: "Cloudflare Pages: プレビュー (feature/seo)",
    },
  },
  {
    name: "I18N_ALLOW_TRANSLATION_LAG=1 は main でも緩和を強制する",
    env: {
      I18N_ALLOW_TRANSLATION_LAG: "1",
      CF_PAGES: "1",
      CF_PAGES_BRANCH: "main",
    },
    expected: { relaxed: true, reason: "I18N_ALLOW_TRANSLATION_LAG=1" },
  },
  {
    name: "I18N_ALLOW_TRANSLATION_LAG=1 はローカルの既定でも緩和を強制する",
    env: { I18N_ALLOW_TRANSLATION_LAG: "1" },
    expected: { relaxed: true, reason: "I18N_ALLOW_TRANSLATION_LAG=1" },
  },
];

for (const { name, env, expected } of modeCases) {
  test(`resolveLagMode: ${name}`, () => {
    assert.deepEqual(resolveLagMode(env), expected);
  });
}

const collect = (relaxed, env = {}) => {
  const logs = [];
  const warns = [];
  const reporter = createLagReporter({
    relaxed,
    env,
    log: (line) => logs.push(line),
    warn: (line) => warns.push(line),
  });
  return { reporter, logs, warns };
};

test("strict の tolerate は AssertionError を再 throw する", () => {
  const { reporter } = collect(false);
  assert.throws(() => reporter.tolerate(() => assert.equal(1, 2)), {
    name: "AssertionError",
  });
  assert.deepEqual(reporter.warnings, []);
});

test("strict の record は既存の assert 失敗と同じ AssertionError を throw する", () => {
  const { reporter } = collect(false);
  assert.throws(() => reporter.record("sourceHash が古い"), {
    name: "AssertionError",
    message: "sourceHash が古い",
  });
  assert.deepEqual(reporter.warnings, []);
});

test("strict の tolerate は成功時に true を返す", () => {
  const { reporter } = collect(false);
  assert.equal(
    reporter.tolerate(() => assert.equal(1, 1)),
    true,
  );
});

test("relaxed の tolerate は AssertionError を warnings に積んで false を返す", () => {
  const { reporter } = collect(true);
  assert.equal(
    reporter.tolerate(() => assert.equal(1, 2, "ラベル: 値が違う")),
    false,
  );
  assert.deepEqual(reporter.warnings, ["ラベル: 値が違う"]);
});

test("relaxed の record は throw せず warnings に積む", () => {
  const { reporter } = collect(true);
  assert.doesNotThrow(() => reporter.record("訳が欠落している"));
  assert.deepEqual(reporter.warnings, ["訳が欠落している"]);
});

test("relaxed の tolerate は成功時に true を返し、warnings を増やさない", () => {
  const { reporter } = collect(true);
  assert.equal(
    reporter.tolerate(() => assert.equal(1, 1)),
    true,
  );
  assert.deepEqual(reporter.warnings, []);
});

test("relaxed でも AssertionError 以外の例外は再 throw する", () => {
  const { reporter } = collect(true);
  assert.throws(
    () =>
      reporter.tolerate(() => {
        throw new TypeError("実装の不具合");
      }),
    TypeError,
  );
  assert.deepEqual(reporter.warnings, []);
});

test("strict でも AssertionError 以外の例外は再 throw する", () => {
  const { reporter } = collect(false);
  assert.throws(
    () =>
      reporter.tolerate(() => {
        throw new TypeError("実装の不具合");
      }),
    TypeError,
  );
});

test("report は relaxed で警告があるとき、警告行と要約行を出す", () => {
  const { reporter, logs, warns } = collect(true);
  reporter.record("sourceHash が古い");
  reporter.record("訳が欠落している");
  reporter.report();
  assert.deepEqual(warns, [
    "警告（翻訳待ち）: sourceHash が古い",
    "警告（翻訳待ち）: 訳が欠落している",
  ]);
  assert.deepEqual(logs, [
    "翻訳待ち 2件（プレビュー用に警告扱い）。mainでは失敗します",
  ]);
});

test("report は GITHUB_ACTIONS=true のとき ::warning:: を出し、改行と % をエスケープする", () => {
  const { reporter, logs } = collect(true, { GITHUB_ACTIONS: "true" });
  reporter.record("1行目\n2行目 100%\r");
  reporter.report();
  assert.deepEqual(logs, [
    "::warning title=翻訳待ち::1行目%0A2行目 100%25%0D",
    "翻訳待ち 1件（プレビュー用に警告扱い）。mainでは失敗します",
  ]);
});

test("report は GITHUB_ACTIONS が無いとき ::warning:: を出さない", () => {
  const { reporter, logs } = collect(true, {});
  reporter.record("sourceHash が古い");
  reporter.report();
  assert.equal(
    logs.some((line) => line.includes("::warning")),
    false,
  );
});

test("report は strict では何も出力しない", () => {
  const { reporter, logs, warns } = collect(false, { GITHUB_ACTIONS: "true" });
  reporter.report();
  assert.deepEqual(logs, []);
  assert.deepEqual(warns, []);
});

test("report は relaxed でも警告が0件なら何も出力しない", () => {
  const { reporter, logs, warns } = collect(true, { GITHUB_ACTIONS: "true" });
  reporter.tolerate(() => assert.equal(1, 1));
  reporter.report();
  assert.deepEqual(logs, []);
  assert.deepEqual(warns, []);
});

test("validate-i18n は緩和・厳格のどちらの指定でもクリーンなツリーで成功する", () => {
  const inheritedKeys = (key) =>
    key === "CF_PAGES" ||
    key === "CF_PAGES_BRANCH" ||
    key === "I18N_STRICT" ||
    key === "I18N_ALLOW_TRANSLATION_LAG" ||
    key.startsWith("GITHUB_");
  const baseEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !inheritedKeys(key)),
  );
  const run = (overrides) =>
    spawnSync(process.execPath, ["scripts/validate-i18n.mjs"], {
      cwd: root,
      env: { ...baseEnv, ...overrides },
      encoding: "utf8",
    });

  const strict = run({ I18N_STRICT: "1" });
  assert.equal(strict.status, 0, strict.stderr);

  const relaxed = run({ I18N_ALLOW_TRANSLATION_LAG: "1" });
  assert.equal(relaxed.status, 0, relaxed.stderr);
  assert.equal(relaxed.stdout.includes("翻訳待ち"), false, relaxed.stdout);
});
