import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { parse as parseYaml } from "yaml";
import {
  calculateTranslationSourceHash,
  translatedLocales,
  translationSourcePaths,
} from "../scripts/i18n-source-hash.mjs";
import {
  calculateInsightSourceHash,
  createTranslationState,
} from "../scripts/pending-insights.mjs";
import { insightPlan } from "../scripts/translation-delta.mjs";
import { protectTranslationText } from "../scripts/translation-protected-text.mjs";
import {
  metaRoute,
  submitGroup,
} from "../scripts/meta-translation-background.mjs";
import {
  collectBatch,
  createDeltaRequest,
  deferredSourceOverrides,
  hashText,
  heldForReview,
  inspectEntries,
  parseArgs,
  pendingTranslationSourcePaths,
  residueKind,
  restoreEditorialRows,
  retryMeta,
} from "../scripts/openai-translation-batch.mjs";

const station = "station-stop-resolution";
const other = "ios-business-card-ocr";
const article = (slug) => "src/content/insights/" + slug + ".md";
const outputFile = (slug, locale) => article(locale + "/" + slug);
const stateFile = "src/i18n/translation-state.json";
const fields = new Set([
  "/frontmatter/title",
  "/body/0",
  "/body/9",
  "/body/12",
]);
const affected = ["fr", "ko", "ru"];

test("回収処理は訳文を整形した後に台帳を作成し、その後は台帳だけを整形する", () => {
  const workflow = parseYaml(
    readFileSync(
      ".github/workflows/collect-openai-translation-batch.yml",
      "utf8",
    ),
  );
  const steps = workflow.jobs.collect.steps;
  const format = steps.findIndex(
    (s) => s.name === "Format collected translation files",
  );
  const update = steps.findIndex((s) =>
    s.run?.includes("npm run update:i18n-state"),
  );
  const commit = steps.findIndex((s) => s.id === "commit");
  assert.ok(format !== -1 && format < update && update < commit);
  assert.match(steps[format].run, /git ls-files --others/u);
  assert.match(steps[format].run, /src\/content\/insights/u);
  assert.match(steps[format].run, /prettier --write/u);
  assert.equal(
    steps[update].env.DEFERRED_INSIGHTS,
    "${{ steps.collector.outputs.deferred_insights }}",
  );
  assert.match(
    steps[update].run,
    /update:i18n-state\s+npx prettier --write src\/i18n\/translation-state\.json\s*$/u,
  );
  assert.ok(
    steps.slice(update + 1, commit).every((s) => !s.run?.includes("prettier")),
  );
});

test("各記事の翻訳台帳はコミットする8言語のファイルと一致する", () => {
  const state = JSON.parse(readFileSync(stateFile, "utf8"));
  for (const [file, entry] of Object.entries(
    state.translationBaseline.insights,
  )) {
    const slug = file.split("/").at(-1).slice(0, -3);
    const texts = translatedLocales.map((locale) =>
      readFileSync(outputFile(slug, locale), "utf8").replaceAll("\r\n", "\n"),
    );
    assert.equal(entry.translations, hashText(JSON.stringify(texts)), file);
  }
});

test("原文の検索例だけが残った場合を本文の未翻訳と区別して記録する", () => {
  const source = "「JR 船橋駅」で検索して「駅」を除く";
  assert.equal(residueKind(source, "JR 船橋駅 (駅)"), "quoted-example-only");
  assert.equal(residueKind(source, "船橋駅を検索"), "other-residue");
  assert.equal(residueKind(source, "検索"), "other-residue");
  assert.equal(residueKind(source, "別の駅"), "other-residue");
});

test("駅名の12項目だけを原文と照合し、正常な訳と数値を保持する", () => {
  const source = readFileSync(
    "editorial/technical-series/" + station + ".md",
    "utf8",
  );
  const entries = insightPlan(null, null, source).entries.filter(
    (e) => fields.has(e.id) || e.id === "/body/1",
  );
  assert.equal(entries.length, 5);
  const rows = entries.map(({ id, source }) => ({
    id,
    text: fields.has(id) ? protectTranslationText(source).text : "Reviewed",
  }));
  for (const locale of affected) {
    const plan = { locale, entries };
    assert.equal(inspectEntries(plan, rows).invalid.length, 4);
    const result = restoreEditorialRows(plan, rows, article(station));
    const { valid, reasons } = inspectEntries(plan, result);
    assert.deepEqual(reasons, []);
    assert.equal(valid.get("/body/1"), "Reviewed");
    assert.deepEqual(valid.get("/body/9").match(/\d+/gu), ["3", "1", "2"]);
    assert.match(valid.get("/body/12"), /2/u);
    assert.equal(restoreEditorialRows(plan, result, article(station)), result);
    const changed = entries.map((e) => ({ ...e, source: e.source + "改訂" }));
    assert.deepEqual(
      restoreEditorialRows(
        { ...plan, entries: changed },
        rows,
        article(station),
      ),
      rows,
    );
    assert.deepEqual(restoreEditorialRows(plan, rows, article(other)), rows);
    assert.deepEqual(
      restoreEditorialRows({ ...plan, locale: "de" }, rows, article(station)),
      rows,
    );
    const broken = rows.map((r) =>
      r.id === "/body/9" ? { ...r, text: "数字がない" } : r,
    );
    const stillBroken = inspectEntries(
      plan,
      restoreEditorialRows(plan, broken, article(station)),
    );
    assert.deepEqual(
      stillBroken.invalid.map((e) => e.id),
      ["/body/9"],
    );
    const duplicate = [...rows, rows[0]];
    assert.equal(
      restoreEditorialRows(plan, duplicate, article(station)),
      duplicate,
    );
  }
});

function fixture(root, dir, revised, reviewed) {
  for (const file of translationSourcePaths) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    copyFileSync(join(root, file), join(dir, file));
  }
  mkdirSync(join(dir, "src/i18n/content"), { recursive: true });
  const sample = (label) =>
    "---\ntitle: " +
    label +
    "\n---\n\n" +
    Array.from({ length: 13 }, (_, i) => label + " " + i).join("\n\n") +
    "\n";
  for (const locale of translatedLocales) {
    const data = "src/i18n/content/" + locale + ".json";
    copyFileSync(join(root, data), join(dir, data));
    mkdirSync(dirname(join(dir, outputFile(other, locale))), {
      recursive: true,
    });
    for (const file of translationSourcePaths.filter((f) =>
      f.startsWith("src/content/insights/"),
    )) {
      if (file === article(other) || (!revised && file === article(station)))
        continue;
      writeFileSync(
        join(dir, dirname(file), locale, file.split("/").at(-1)),
        sample("Published"),
      );
    }
  }
  process.chdir(dir);
  const old = revised ? sample("旧原稿") : null;
  if (reviewed) {
    // Pin the case to the approved drafts so ordinary edits to the live
    // articles do not need to preserve the original paragraphs forever.
    for (const [slug, date] of [
      [station, "2027-01-01"],
      [other, "2027-01-02"],
    ]) {
      const draft = readFileSync(
        join(root, "editorial/technical-series/" + slug + ".md"),
        "utf8",
      );
      writeFileSync(
        article(slug),
        draft.replace("{{PUBLISH_DATE}}", date + "T11:30:00+09:00"),
      );
    }
  } else {
    writeFileSync(article(station), old ?? sample("駅名検索"));
    writeFileSync(article(other), sample("名刺認識"));
  }
  const pendingInsights = Object.fromEntries(
    (revised ? [other] : [station, other]).map((slug) => [
      slug,
      {
        locales: translatedLocales,
        sourceHash: calculateInsightSourceHash(dir, slug),
      },
    ]),
  );
  const state = createTranslationState(dir, { pendingInsights });
  writeFileSync(stateFile, JSON.stringify(state));
  if (revised) {
    const git = (...args) =>
      execFileSync("git", args, { cwd: dir, stdio: "pipe" });
    git("init", "-q");
    git("add", article(station));
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "-qm",
      "baseline",
    );
    writeFileSync(article(station), sample("駅名検索"));
  }
  const sourceHash = calculateTranslationSourceHash(dir);
  const requests = [];
  for (const slug of [station, other])
    for (const locale of translatedLocales) {
      const sourcePath = article(slug);
      const prior = slug === station ? old : null;
      const target = prior ? sample("Published") : null;
      const plan = insightPlan(prior, target, readFileSync(sourcePath, "utf8"));
      const digest = hashText(
        JSON.stringify([
          state.translationBaseline.insights[sourcePath]?.source,
          target,
          plan.entries,
        ]),
      );
      requests.push(
        createDeltaRequest(
          { version: 1, kind: "insight", sourcePath, locale, sourceHash },
          { ...plan, digest },
          metaRoute(),
        ),
      );
    }
  return { state, sourceHash, requests };
}

async function simulate(mode) {
  const root = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "systems-isolation-"));
  const previousFetch = globalThis.fetch;
  const keys = [
    "GITHUB_TOKEN",
    "GITHUB_REPOSITORY",
    "GITHUB_EVENT_NAME",
    "META_AUTO_REPAIR",
    "OPENAI_TRANSLATION_API_KEY",
    "META_TRANSLATION_API_KEY",
    "RUNNER_TEMP",
    "GITHUB_OUTPUT",
  ];
  const saved = keys.map((k) => [k, process.env[k]]);
  const revised = mode === "revision";
  try {
    const { state, sourceHash, requests } = fixture(
      root,
      dir,
      revised,
      mode === "reviewed",
    );
    for (const key of keys) delete process.env[key];
    Object.assign(process.env, {
      GITHUB_EVENT_NAME: "schedule",
      META_AUTO_REPAIR: "true",
      META_TRANSLATION_API_KEY: "fixture",
      RUNNER_TEMP: dir,
      GITHUB_OUTPUT: join(dir, "steps"),
    });
    let ledger;
    const store = {
      read: async () => structuredClone(ledger),
      save: async (value) => {
        ledger = structuredClone(value);
      },
    };
    const posts = [],
      reads = [];
    const send = async (url, init) => {
      assert.equal(new URL(url).origin, "https://api.meta.ai");
      if (init.method === "POST") {
        const request = JSON.parse(init.body);
        posts.push(request);
        return Response.json({ id: "resp_" + posts.length });
      }
      const id = url.split("/").at(-1);
      const req = posts[Number(id.slice(5)) - 1];
      const input = JSON.parse(req.input);
      reads.push(input.sourcePath);
      const translations = input.entries.map(({ id, source }) => {
        const rejected =
          mode === "retry" || mode === "mixed-retry"
            ? input.targetLocale === "fr" && id === "/body/0"
            : fields.has(id) && affected.includes(input.targetLocale);
        const keepJapanese =
          (input.sourcePath === article(station) ||
            (mode === "mixed-retry" &&
              !req.metadata.translation_group.endsWith("-retry"))) &&
          rejected;
        return {
          id,
          text: keepJapanese
            ? source
            : source.replace(
                /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu,
                "Translated",
              ),
        };
      });
      return Response.json({
        id,
        status: "completed",
        model: req.model,
        metadata: req.metadata,
        output: [{ content: [{ text: JSON.stringify({ translations }) }] }],
      });
    };
    globalThis.fetch = send;
    const parent = await submitGroup(
      store,
      null,
      sourceHash,
      requests,
      "fixture",
      null,
      send,
    );
    assert.equal(posts.length, 16);
    const collect = () => collectBatch(parseArgs(["collect"]), store);
    if (mode === "reviewed") {
      ledger.reviewParent = hashText(JSON.stringify(ledger.parent));
      process.env.GITHUB_EVENT_NAME = "push";
      delete process.env.META_AUTO_REPAIR;
      await collect();
      assert.equal(posts.length, 16);
      assert.equal(reads.length, 16);
      assert.equal(ledger.retry, undefined);
      const steps = readFileSync(process.env.GITHUB_OUTPUT, "utf8");
      assert.ok(steps.includes("processed_batch_id=" + parent + "\n"));
      assert.doesNotMatch(steps, /deferred_insights/u);
      const next = createTranslationState(dir, state);
      assert.equal(next.sourceHash, sourceHash);
      assert.deepEqual(pendingTranslationSourcePaths(dir, next), []);
      for (const locale of translatedLocales) {
        for (const slug of [station, other])
          assert.ok(existsSync(outputFile(slug, locale)));
        const articleText = readFileSync(outputFile(station, locale), "utf8");
        assert.ok(articleText.includes('search("ＪＲ　船橋駅")'));
        assert.ok(articleText.includes("船橋駅 R1"));
        assert.ok(!articleText.includes("ACECORE_KEEP_"));
      }
      return;
    }
    if (mode === "incomplete") {
      ledger.parent.entries.pop();
      await assert.rejects(collect(), /Pending source missing/u);
      assert.equal(ledger.reviewParent, undefined);
      for (const locale of translatedLocales)
        assert.equal(existsSync(outputFile(other, locale)), false);
      assert.equal(posts.length, 16);
      return;
    }
    const submissions =
      mode === "mixed-retry" ? 18 : mode === "retry" ? 17 : 16;
    if (mode === "retry" || mode === "mixed-retry") {
      await collect();
      assert.equal(posts.length, submissions);
      assert.deepEqual(
        JSON.parse(posts.at(-1).input).entries.map((e) => e.id),
        ["/body/0"],
      );
      assert.equal(existsSync(outputFile(other, "en")), false);
    }
    await collect();
    const body = readFileSync(process.env.GITHUB_OUTPUT, "utf8");
    const id = body.match(/^batch_id=(.*)$/mu)?.[1];
    assert.match(id, new RegExp("^" + parent + "-partial-[a-f0-9]{64}$"));
    assert.ok(!body.includes("processed_batch_id=" + parent + "\n"));
    assert.ok(
      readFileSync(
        join(dir, "openai-translation-" + id + ".md"),
        "utf8",
      ).includes(article(station)),
    );
    assert.equal(heldForReview(ledger, "schedule"), true);
    assert.deepEqual(ledger.releasedPaths, [article(other)]);
    for (const locale of translatedLocales) {
      assert.match(
        readFileSync(outputFile(other, locale), "utf8"),
        /Translated/u,
      );
      const held = outputFile(station, locale);
      if (revised) assert.match(readFileSync(held, "utf8"), /Published/u);
      else assert.equal(existsSync(held), false);
    }
    const deferred = JSON.parse(body.match(/^deferred_insights=(.*)$/mu)[1]);
    assert.deepEqual(deferred, [article(station)]);
    const next = createTranslationState(
      dir,
      state,
      deferredSourceOverrides(state, deferred),
    );
    assert.deepEqual(pendingTranslationSourcePaths(dir, next), [
      article(station),
    ]);
    assert.notEqual(next.sourceHash, sourceHash);
    assert.ok(next.translationBaseline.insights[article(other)]);
    assert.deepEqual(
      next.translationBaseline.insights[article(station)],
      state.translationBaseline.insights[article(station)],
    );
    if (!revised)
      assert.equal(
        next.sourceHash,
        calculateTranslationSourceHash(dir, {
          excludedInsightSlugs: [station],
        }),
      );
    writeFileSync(stateFile, JSON.stringify(next));
    reads.length = 0;
    await collect();
    assert.equal(reads.length, 0);
    process.env.GITHUB_EVENT_NAME = "workflow_dispatch";
    await retryMeta({ batchId: parent, dryRun: true }, store);
    assert.deepEqual(reads, Array(8).fill(article(station)));
    assert.equal(posts.length, submissions);
    if (mode === "mixed-retry") {
      reads.length = 0;
      await assert.rejects(collect(), /Retry entries differ/u);
      assert.deepEqual(reads, Array(9).fill(article(station)));
      ledger.retry.retryHash = "f".repeat(64);
      await assert.rejects(collect(), /Changed retry/u);
      assert.equal(posts.length, submissions);
    }
    if (revised) {
      writeFileSync(outputFile(station, "fr"), "unauthorized modification");
      assert.throws(
        () => deferredSourceOverrides(state, deferred),
        /differ from their published baseline/u,
      );
    }
  } finally {
    process.chdir(root);
    globalThis.fetch = previousFetch;
    for (const [k, v] of saved)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    rmSync(dir, { recursive: true, force: true });
  }
}

test("上限超過の新規記事を全言語保留し、正常な8訳だけを回収して次回の処理から除外する", () =>
  simulate("new"));
test("改訂記事の保留中は旧訳と旧原本のハッシュを保ち、改変された旧訳は拒否する", () =>
  simulate("revision"));
test("予約再翻訳が失敗しても正常な別記事は回収し、再送しない", () =>
  simulate("retry"));
test("再翻訳の一部だけ失敗した場合も成功した別記事は反映し、残る再試行の照合を維持する", () =>
  simulate("mixed-retry"));
test("応答の欠落は部分回収せずに停止する", () => simulate("incomplete"));
test("手動確認待ちの2記事を既存16応答で復旧し、12項目以外とコードの検索語を維持する", () =>
  simulate("reviewed"));
