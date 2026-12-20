import { createHash, createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { format } from "prettier";
import { omissions } from "./validate-implementation.mjs";

const repo = "acecore-systems/acecore-systems";
const read = (f) => readFileSync(f, "utf8").replaceAll("\r\n", "\n");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const target = (x) => "src/content/insights/" + x.slug + ".md";
function requireThat(ok, reason) {
  if (!ok) throw new Error(reason);
}
export const plan = JSON.parse(read("editorial/series-schedule.json"));
export const digest = (p) => sha(JSON.stringify(p));
const draft = (x) => read("editorial/technical-series/" + x.slug + ".md");
export function validate(p) {
  requireThat(
    p.account === "acecorenet" &&
      p.timezone === "Asia/Tokyo" &&
      p.start === "09:00",
    "投稿先または時間が不正",
  );
  const seen = new Set();
  let last = "";
  for (const x of p.items) {
    requireThat(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x.slug) && !seen.has(x.slug),
      "slug重複または不正",
    );
    seen.add(x.slug);
    requireThat(
      /^\d{4}-\d\d-\d\d$/.test(x.date) &&
        new Date(x.date).toISOString().slice(0, 10) === x.date &&
        x.date > last,
      "日付重複または順序不正",
    );
    last = x.date;
    const body = draft(x);
    requireThat(
      sha(body) === x.sha256 &&
        body.split("\n").includes('title: "' + x.title + '"') &&
        body.split("{{PUBLISH_DATE}}").length === 2 &&
        !omissions(body).length,
      "原稿を再確認 " + x.slug,
    );
    const copy = x.text.slice(0, -x.url.length);
    requireThat(
      x.url === "https://systems.acecore.net/insights/" + x.slug + "/" &&
        x.text.endsWith("\n" + x.url) &&
        copy.trim() &&
        !/https?:|@/i.test(copy) &&
        [...copy].reduce((n, c) => n + (c.codePointAt(0) < 128 ? 1 : 2), 23) <=
          280,
      "告知文を再確認 " + x.slug,
    );
  }
  requireThat(seen.size > 0, "空の計画");
  return digest(p);
}
export function due(p, approval, now) {
  requireThat(approval === validate(p), "承認された計画と不一致");
  const jst = new Date(now.getTime() + 9 * 3600000).toISOString();
  return jst.slice(11, 16) >= "09:00" && jst.slice(11, 16) < "12:00"
    ? p.items.find((x) => x.date === jst.slice(0, 10))
    : undefined;
}
const source = (x) =>
  draft(x).replace("{{PUBLISH_DATE}}", x.date + "T09:00:00+09:00");
export async function stage(x) {
  const file = target(x),
    list = "src/lib/insight-links.mjs",
    state = "src/i18n/translation-state.json";
  const cfg = JSON.parse(read(state)),
    links = read(list),
    anchor = "export const insightSlugs = Object.freeze([\n";
  requireThat(
    !existsSync(file) &&
      !cfg.pendingInsights?.[x.slug] &&
      links.includes(anchor) &&
      !links.includes('"' + x.slug + '"'),
    "登録済みまたは構造変更",
  );
  cfg.pendingInsights ??= {};
  cfg.pendingInsights[x.slug] = {
    sourceHash: sha(source(x)),
    locales: cfg.locales,
  };
  const next = await format(JSON.stringify(cfg), { parser: "json" });
  writeFileSync(file, source(x), { flag: "wx" });
  writeFileSync(list, links.replace(anchor, anchor + '  "' + x.slug + '",\n'));
  writeFileSync(state, next);
  return [file, list, state];
}
export function matches(x, html) {
  return (
    html.includes('<link rel="canonical" href="' + x.url + '">') &&
    html.includes("<h1>" + x.title + "</h1>") &&
    html.includes(
      'property="article:published_time" content="' +
        x.date +
        'T00:00:00.000Z"',
    ) &&
    html.includes("検証結果") &&
    !/name="robots"[^>]*noindex/i.test(html)
  );
}
const env = process.env;
const run = (cmd, ...args) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    timeout: 60000,
    env: {
      ...env,
      X_API_KEY: "",
      X_API_SECRET: "",
      X_ACCESS_TOKEN: "",
      X_ACCESS_SECRET: "",
    },
  }).trim();
const git = (...args) => run("git", ...args);
const gh = (...args) => run("gh", ...args);
const encode = (v) =>
  encodeURIComponent(v).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
async function twitter(text) {
  const url = text
    ? "https://api.x.com/2/tweets"
    : "https://api.x.com/2/users/me";
  const method = text ? "POST" : "GET";
  const fields = {
    oauth_consumer_key: env.X_API_KEY,
    oauth_nonce: randomBytes(20).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: env.X_ACCESS_TOKEN,
    oauth_version: "1.0",
  };
  const pairs = Object.entries(fields)
    .map(([k, v]) => k + "=" + encode(v))
    .sort()
    .join("&");
  const key = [env.X_API_SECRET, env.X_ACCESS_SECRET].map(encode).join("&");
  fields.oauth_signature = createHmac("sha1", key)
    .update([method, url, pairs].map(encode).join("&"))
    .digest("base64");
  const authorization =
    "OAuth " +
    Object.entries(fields)
      .map(([k, v]) => k + '="' + encode(v) + '"')
      .join(", ");
  const res = await fetch(url, {
    method,
    headers: { authorization, "Content-Type": "application/json" },
    body: text ? JSON.stringify({ text }) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  requireThat(res.ok, "X API HTTP " + res.status);
  return (await res.json()).data;
}
export async function publishOnce(x, ops) {
  const user = await ops.identity();
  requireThat(
    user?.username?.toLowerCase() === plan.account,
    "X投稿先の不一致",
  );
  const html = await ops.production(x);
  requireThat(matches(x, html), "本番確認未完了");
  await ops.claim(x);
  const result = await ops.send(x.text);
  requireThat(/^\d+$/.test(result?.id), "X投稿結果不明。自動再送禁止");
  await ops.record(x, result.id);
  return result.id;
}

const guard = (x) =>
  requireThat(
    due(plan, env.APPROVED_PLAN, new Date())?.slug === x.slug,
    "配信時間外",
  );
const tag = (x) => "refs/tags/series-x/" + x.slug;
const mark = (ref, commit) =>
  gh(
    "api",
    "-X",
    "POST",
    "repos/" + repo + "/git/refs",
    "-f",
    "ref=" + ref,
    "-f",
    "sha=" + commit,
    "--silent",
  );
async function deploy(x) {
  const base = git("rev-parse", "HEAD");
  const branch = "publish/series-" + x.date + "-" + x.slug;
  const files = await stage(x);
  git("switch", "-c", branch);
  git("add", "--", ...files);
  requireThat(
    git("diff", "--cached", "--name-only").split("\n").sort().join() ===
      files.sort().join(),
    "公開差分を確認してください",
  );
  git(
    "-c",
    "user.name=Series release",
    "-c",
    "user.email=41898282+github-actions[bot]@users.noreply.github.com",
    "commit",
    "-m",
    "技術記事を公開 " + x.slug,
  );
  const head = git("rev-parse", "HEAD");
  git("push", "origin", "HEAD:refs/heads/" + branch);
  const pr = gh(
    "pr",
    "create",
    "--base",
    "main",
    "--head",
    branch,
    "--draft",
    "--title",
    x.title,
    "--body",
    "承認済み計画 " +
      env.APPROVED_PLAN +
      "\n対象 " +
      x.url +
      "\n原稿 SHA256 " +
      x.sha256,
  );
  console.log(pr);
  gh("pr", "ready", pr);
  for (let i = 0; i < 45; i++) {
    await sleep(20000);
    const r = JSON.parse(
      gh(
        "pr",
        "view",
        pr,
        "--json",
        "headRefOid,baseRefName,mergeStateStatus,state,statusCheckRollup",
      ),
    );
    requireThat(
      r.headRefOid === head && r.baseRefName === "main" && r.state === "OPEN",
      "PR変更",
    );
    const checks = r.statusCheckRollup;
    if (
      checks.some((c) =>
        ["FAILURE", "CANCELLED", "TIMED_OUT", "ACTION_REQUIRED"].includes(
          c.conclusion,
        ),
      )
    )
      throw new Error("CI失敗");
    if (
      r.mergeStateStatus !== "CLEAN" ||
      !["Build and Format", "Cloudflare Pages"].every((name) =>
        checks.some((c) => c.name === name && c.conclusion === "SUCCESS"),
      )
    )
      continue;
    requireThat(
      git("ls-remote", "origin", "refs/heads/main").split(/\s/)[0] === base,
      "main更新。再確認が必要",
    );
    guard(x);
    gh("pr", "merge", pr, "--squash", "--match-head-commit", head);
    const merged = JSON.parse(
      gh("pr", "view", pr, "--json", "state,mergeCommit"),
    );
    requireThat(merged.state === "MERGED", "マージ未完了");
    return merged.mergeCommit.oid;
  }
  throw new Error("CI待機時間超過");
}
async function production(x) {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(x.url, {
        redirect: "error",
        headers: { "Cache-Control": "no-cache" },
        signal: AbortSignal.timeout(10000),
      });
      if (
        res.status === 200 &&
        !/noindex/i.test(res.headers.get("x-robots-tag") || "")
      ) {
        const html = await res.text();
        if (matches(x, html)) return html;
      }
    } catch {
      /* 本番の読み取りだけを再試行 */
    }
    await sleep(20000);
  }
  throw new Error("本番未反映。Xに送信しません");
}
async function release() {
  requireThat(
    env.GITHUB_REPOSITORY === repo &&
      env.GITHUB_REF === "refs/heads/main" &&
      env.GITHUB_ACTIONS === "true",
    "main専用",
  );
  const x = due(plan, env.APPROVED_PLAN, new Date());
  if (!x) {
    console.log("配信対象なし");
    return;
  }
  for (const k of [
    "GH_TOKEN",
    "X_API_KEY",
    "X_API_SECRET",
    "X_ACCESS_TOKEN",
    "X_ACCESS_SECRET",
  ])
    requireThat(env[k], k + " 未設定");
  requireThat(
    !git("ls-remote", "origin", tag(x)),
    "送信処理済み。手動照合してください",
  );
  requireThat(
    (await twitter())?.username?.toLowerCase() === plan.account,
    "投稿先が異なります",
  );
  requireThat(!existsSync(target(x)), "公開済みのため自動送信を保留");
  guard(x);
  const commit = await deploy(x);
  const id = await publishOnce(x, {
    identity: () => twitter(),
    production,
    claim: () => {
      guard(x);
      const remote = JSON.parse(
        gh("api", "repos/" + repo + "/contents/" + target(x) + "?ref=main"),
      );
      requireThat(
        Buffer.from(remote.content, "base64").toString("utf8") === source(x),
        "公開後の原稿変更",
      );
      mark(tag(x), commit);
    },
    send: twitter,
    record: (_, id) => {
      console.log("https://x.com/" + plan.account + "/status/" + id);
      mark("refs/tags/series-posted/" + x.slug + "/" + id, commit);
    },
  });
  console.log("投稿完了", id);
}
if (import.meta.main) {
  console.log("計画ID", validate(plan));
  if (process.argv[2] === "--release") await release();
}
