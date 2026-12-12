import assert from "node:assert/strict";

const translationBranchPrefix = "translation/";

export function resolveLagMode(env = process.env) {
  if (env.I18N_STRICT === "1") {
    return { relaxed: false, reason: "I18N_STRICT=1" };
  }
  if (env.I18N_ALLOW_TRANSLATION_LAG === "1") {
    return { relaxed: true, reason: "I18N_ALLOW_TRANSLATION_LAG=1" };
  }
  if (env.CF_PAGES === "1") {
    const branch = env.CF_PAGES_BRANCH ?? "";
    if (branch === "") {
      return { relaxed: false, reason: "Cloudflare Pages: ブランチ名なし" };
    }
    if (branch === "main" || branch.startsWith(translationBranchPrefix)) {
      return {
        relaxed: false,
        reason: `Cloudflare Pages: 本番または翻訳ブランチ (${branch})`,
      };
    }
    return {
      relaxed: true,
      reason: `Cloudflare Pages: プレビュー (${branch})`,
    };
  }
  if (env.GITHUB_EVENT_NAME === "pull_request") {
    const head = env.GITHUB_HEAD_REF ?? "";
    if (head === "") {
      return { relaxed: false, reason: "GitHub pull_request: head ref なし" };
    }
    if (head.startsWith(translationBranchPrefix)) {
      return {
        relaxed: false,
        reason: `GitHub pull_request: 翻訳ブランチ (${head})`,
      };
    }
    return {
      relaxed: true,
      reason: `GitHub pull_request: 通常ブランチ (${head})`,
    };
  }
  return { relaxed: false, reason: "既定（main push・ローカル）" };
}

// GitHub Actions のワークフローコマンド値として解釈される文字をエスケープする。
const escapeCommandValue = (value) =>
  value.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

export function createLagReporter({
  relaxed,
  env = process.env,
  log = console.log,
  warn = console.warn,
}) {
  const warnings = [];
  return {
    relaxed,
    warnings,
    tolerate(fn) {
      try {
        fn();
        return true;
      } catch (error) {
        if (!relaxed || !(error instanceof assert.AssertionError)) throw error;
        warnings.push(error.message.split(/\r?\n/u, 1)[0]);
        return false;
      }
    },
    record(message) {
      if (!relaxed) throw new assert.AssertionError({ message });
      warnings.push(message);
    },
    report() {
      if (!relaxed || warnings.length === 0) return;
      for (const message of warnings) {
        warn(`警告（翻訳待ち）: ${message}`);
      }
      if (env.GITHUB_ACTIONS === "true") {
        for (const message of warnings) {
          log(`::warning title=翻訳待ち::${escapeCommandValue(message)}`);
        }
      }
      log(
        `翻訳待ち ${warnings.length}件（プレビュー用に警告扱い）。mainでは失敗します`,
      );
    },
  };
}
