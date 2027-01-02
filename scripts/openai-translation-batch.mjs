import {
  gitLedger,
  groupId,
  metaRoute,
  pollGroup,
  submitGroup,
} from "./meta-translation-background.mjs";
import { parse } from "yaml";
import { insightPlan } from "./translation-delta.mjs";
import { reviewedInsightText } from "./reviewed-insight-translations.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import selection from "../config/ai-models.generated.json" with { type: "json" };
import { contactFormCopy } from "../src/i18n/contact-form.ts";
import { ui } from "../src/i18n/ui.ts";
import {
  calculateTranslationSourceHash,
  translatedLocales,
  translationSourcePaths,
  structuredTranslationTargets,
} from "./i18n-source-hash.mjs";
import {
  fencedCodeBlocks,
  protectTranslationText,
  restoreTranslationText,
} from "./translation-protected-text.mjs";

import { getPendingContentSourcePaths } from "./pending-content.mjs";
import {
  assertHeldArticleUnchanged,
  pendingArticleRevisions,
  pendingFixedRevisionPaths,
} from "./translation-baseline.mjs";
import { validatePendingInsights } from "./pending-insights.mjs";
import { pendingSourceOverrides } from "./stage-seo-translation.mjs";

const API_BASE_URL = "https://api.openai.com/v1";
const BATCH_ENDPOINT = "/v1/responses";
const BATCH_EFFORT = "medium";
const BATCH_METADATA_KEY = "translation_system";
const BATCH_METADATA_VALUE = "acecore-systems-v1";
const CUSTOM_ID_PREFIX = "acecore-systems:";
const SOURCE_MARKER_PREFIX = "<!-- openai-translation-source:";
const SOURCE_MARKER_SUFFIX = " -->";
const BATCH_MARKER_PREFIX = "<!-- openai-translation-batch:";
const BATCH_MARKER_SUFFIX = " -->";
const ZERO_SHA = "0000000000000000000000000000000000000000";

function isModelId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_.-]{1,128}$/u.test(value);
}

function getTranslationRoute() {
  const model = selection?.features?.["acecore-systems.translation.batch"];
  if (
    selection?.schema_version !== 1 ||
    typeof selection.policy_revision !== "string" ||
    !/^\d{4}-\d{2}-\d{2}\.[1-9]\d*$/u.test(selection.policy_revision) ||
    model?.profile !== "text.batch" ||
    model.provider !== "openai" ||
    model.execution_mode !== "provider_batch" ||
    model.reasoning_effort !== BATCH_EFFORT ||
    !isModelId(model.api_model_id)
  ) {
    throw new Error("Unsupported translation model selection");
  }
  return {
    model: model.api_model_id,
    effort: model.reasoning_effort,
    policyRevision: selection.policy_revision,
  };
}

function getSavedTranslationRoute(metadata) {
  const model = metadata?.requested_model;
  const effort = metadata?.requested_effort;
  const policyRevision = metadata?.requested_policy_revision;
  if (
    !isModelId(model) ||
    effort !== BATCH_EFFORT ||
    (policyRevision !== undefined &&
      (typeof policyRevision !== "string" ||
        !/^\d{4}-\d{2}-\d{2}\.[1-9]\d*$/u.test(policyRevision)))
  ) {
    throw new Error("Retry parent model or effort requires reconciliation");
  }
  return { model, effort, policyRevision };
}

const sourceTargetPaths = structuredTranslationTargets;

const stableKeys = new Set([
  "accent",
  "contactFormAction",
  "consultationTrack",
  "detailUrl",
  "email",
  "externalUrl",
  "ga4Id",
  "href",
  "icon",
  "id",
  "image",
  "key",
  "name",
  "number",
  "phone",
  "pricingKey",
  "pricingKeys",
  "primaryCtaHref",
  "secondaryCtaHref",
  "src",
  "turnstileSiteKey",
  "track",
  "uploadedImage",
]);

const textResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["translations"],
  properties: {
    translations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "text"],
        properties: {
          id: { type: "string" },
          text: { type: "string" },
        },
      },
    },
  },
};

const markdownResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["markdown"],
  properties: {
    markdown: { type: "string" },
  },
};

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value) {
  return value.replace(/\r\n/gu, "\n");
}

export function hashText(value) {
  return createHash("sha256").update(normalizeText(value)).digest("hex");
}

function runGit(args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function tryRunGit(args) {
  try {
    return runGit(args);
  } catch {
    return null;
  }
}

function resolveRevision(value, label) {
  if (!value || value === "HEAD") return "HEAD";
  if (!/^[0-9a-f]{40}$/iu.test(value)) {
    throw new Error(`${label} must be HEAD or a full commit SHA`);
  }
  return value;
}

export function parseArgs(argv) {
  const command = argv[0];
  if (!["submit", "collect", "retry"].includes(command)) {
    throw new Error(
      "Usage: openai-translation-batch.mjs <submit|collect|retry> [options]",
    );
  }

  const options = {
    command,
    base: null,
    head: "HEAD",
    processedBatches: new Set(),
    batchId: null,
    dryRun: false,
    maxRetryRequests: 10,
    planPath: null,
    expectedPlanPath: null,
    receiptPath: null,
  };
  for (const argument of argv.slice(1)) {
    if (argument === "--dry-run") {
      options.dryRun = true;
    } else if (
      /^--(?:plan-path|expected-plan-path|receipt-path)=/u.test(argument)
    ) {
      const [flag, ...parts] = argument.split("=");
      const value = parts.join("=");
      if (command !== "retry" || !value || /[\0\r\n]/u.test(value))
        throw new Error("retry report paths must be nonempty local paths");
      options[
        {
          "--plan-path": "planPath",
          "--expected-plan-path": "expectedPlanPath",
          "--receipt-path": "receiptPath",
        }[flag]
      ] = value;
    } else if (argument.startsWith("--max-retry-requests=")) {
      const value = argument.slice("--max-retry-requests=".length);
      if (command !== "retry" || !/^(?:[1-9]|1[0-9]|20)$/u.test(value))
        throw new Error(
          "max-retry-requests requires retry and an integer from 1 to 20",
        );
      options.maxRetryRequests = Number(value);
    } else if (argument.startsWith("--batch-id=")) {
      options.batchId = argument.slice("--batch-id=".length);
      if (
        !/^(?:batch_[A-Za-z0-9_-]{1,100}|meta-[a-f0-9]{64})$/u.test(
          options.batchId,
        )
      ) {
        throw new Error("batch-id must be an OpenAI Batch ID or Meta group ID");
      }
    } else if (argument.startsWith("--base=")) {
      options.base = argument.slice("--base=".length) || null;
    } else if (argument.startsWith("--head=")) {
      options.head = argument.slice("--head=".length) || "HEAD";
    } else if (argument.startsWith("--processed-batches=")) {
      options.processedBatches = new Set(
        argument
          .slice("--processed-batches=".length)
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      );
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  options.head = resolveRevision(options.head, "head");
  if (command === "retry" && !options.batchId) {
    throw new Error("retry requires an explicit --batch-id");
  }
  if (command !== "retry" && options.batchId) {
    throw new Error("batch-id is only supported for an explicit retry");
  }
  if (command !== "retry" && options.dryRun)
    throw new Error("dry-run is only supported for an explicit retry");
  if (options.planPath && !options.dryRun)
    throw new Error("plan-path requires dry-run");
  if ((options.expectedPlanPath || options.receiptPath) && options.dryRun)
    throw new Error("expected-plan-path and receipt-path require a live retry");
  if (options.expectedPlanPath && !options.receiptPath)
    throw new Error("expected-plan-path requires receipt-path");
  if (options.base === ZERO_SHA) options.base = null;
  if (options.base) options.base = resolveRevision(options.base, "base");
  return options;
}

function isStableKey(key) {
  return stableKeys.has(key) || /(?:Href|Url)$/u.test(key);
}

function isJapaneseSourcePath(filePath) {
  return (
    sourceTargetPaths.has(filePath) ||
    /^src\/content\/insights\/[^/]+\.md$/u.test(filePath) ||
    filePath === "src/i18n/ui.ts" ||
    filePath === "src/i18n/contact-form.ts"
  );
}

function listChangedSourcePaths(base, head) {
  const args = base
    ? [
        "diff",
        "--name-only",
        base,
        head,
        "--",
        ...translationSourcePaths,
        "src/i18n/ui.ts",
        "src/i18n/contact-form.ts",
      ]
    : [
        "diff-tree",
        "--no-commit-id",
        "--name-only",
        "-r",
        head,
        "--",
        ...translationSourcePaths,
        "src/i18n/ui.ts",
        "src/i18n/contact-form.ts",
      ];
  const output = tryRunGit(args);
  if (!output) return [];
  return [
    ...new Set(output.split(/\r?\n/gu).filter(isJapaneseSourcePath)),
  ].sort();
}

function toJsonPointer(segments) {
  return `/${segments
    .map((segment) => segment.replaceAll("~", "~0").replaceAll("/", "~1"))
    .join("/")}`;
}

function listTextEntries(value, segments = [], { omitStable = false } = {}) {
  const key = segments.at(-1) ?? "";
  if (omitStable && isStableKey(key)) return [];
  if (typeof value === "string") {
    return [{ id: toJsonPointer(segments), source: value }];
  }
  if (value === null || typeof value !== "object") return [];
  if (Array.isArray(value)) {
    return value.flatMap((child, index) =>
      listTextEntries(child, [...segments, String(index)], { omitStable }),
    );
  }
  return Object.entries(value).flatMap(([key, child]) =>
    listTextEntries(child, [...segments, key], { omitStable }),
  );
}

function getSourceValue(sourcePath) {
  if (sourceTargetPaths.has(sourcePath)) {
    return JSON.parse(readFileSync(sourcePath, "utf8"));
  }
  if (sourcePath === "src/i18n/ui.ts") return ui.ja;
  if (sourcePath === "src/i18n/contact-form.ts") return contactFormCopy.ja;
  throw new Error(`Unsupported structured translation source: ${sourcePath}`);
}

function createResponseFormat(name, schema) {
  return { type: "json_schema", name, strict: true, schema };
}

function encodeMetadata(metadata) {
  return `${CUSTOM_ID_PREFIX}${Buffer.from(JSON.stringify(metadata)).toString("base64url")}`;
}

export function decodeMetadata(customId) {
  if (!customId.startsWith(CUSTOM_ID_PREFIX)) {
    throw new Error("Unexpected OpenAI Batch custom_id");
  }
  const parsed = JSON.parse(
    Buffer.from(customId.slice(CUSTOM_ID_PREFIX.length), "base64url").toString(
      "utf8",
    ),
  );
  if (
    !isRecord(parsed) ||
    parsed.version !== 1 ||
    !["content", "ui", "contact", "insight"].includes(parsed.kind) ||
    typeof parsed.locale !== "string" ||
    typeof parsed.sourcePath !== "string" ||
    !/^[a-f0-9]{64}$/u.test(parsed.sourceHash) ||
    (parsed.protectionVersion !== undefined && parsed.protectionVersion !== 1)
  ) {
    throw new Error("OpenAI Batch custom_id metadata is invalid");
  }
  return parsed;
}

export function createStructuredRequest(
  metadata,
  source,
  route = getTranslationRoute(),
) {
  const entries = listTextEntries(source, [], {
    omitStable: metadata.kind === "content",
  });
  return entriesRequest(metadata, entries, route);
}
function entriesRequest(metadata, entries, route) {
  if (entries.length === 0) return null;
  return {
    custom_id: encodeMetadata({ ...metadata, protectionVersion: 1 }),
    method: "POST",
    url: BATCH_ENDPOINT,
    body: {
      model: route.model,
      reasoning: { effort: route.effort },
      instructions: [
        "Translate Japanese Acecore Systems website copy into the requested target locale.",
        "Return one translation for every supplied id.",
        "Do not change placeholders, URLs, inline code, numeric values, product names, or code-like tokens.",
        "Copy each {ACECORE_KEEP_...} token exactly once, unchanged. These tokens represent immutable source text and will be restored locally. Do not add formatting around them or replace them with words.",
        "Use natural professional website language. Return only the requested JSON object.",
      ].join("\n"),
      input: JSON.stringify({
        targetLocale: metadata.locale,
        sourcePath: metadata.sourcePath,
        entries: entries.map((entry) => ({
          ...entry,
          source: protectTranslationText(entry.source).text,
        })),
      }),
      text: {
        format: createResponseFormat("translation_entries", textResponseSchema),
      },
    },
  };
}

export function createInsightRequest(
  metadata,
  markdown,
  route = getTranslationRoute(),
) {
  return {
    custom_id: encodeMetadata({ ...metadata, protectionVersion: 1 }),
    method: "POST",
    url: BATCH_ENDPOINT,
    body: {
      model: route.model,
      reasoning: { effort: route.effort },
      instructions: [
        "Translate this Japanese Acecore Systems Insight article into the requested target locale.",
        "Return the entire Markdown document including YAML frontmatter.",
        "Keep frontmatter keys, author, date, lastUpdated, image, uploadedImage, URLs, image destinations, placeholders, inline code, and fenced code unchanged.",
        "Preserve every numeric token exactly, including prose and visible frontmatter. Do not spell digits out as words or omit counts when paraphrasing; retain 0 rather than zero or no users.",
        "After JSON decoding, fenced code must be identical to the source, including comments, indentation, and literal backslashes. Do not escape code a second time.",
        "Copy each {ACECORE_KEEP_...} token exactly once, unchanged. These tokens represent immutable source text and will be restored locally. Do not add formatting around them or replace them with words. A standalone CODE token represents an entire fenced code block; do not wrap it in another code block.",
        "Translate all user-visible prose, including visible frontmatter strings, headings, labels, lists, tables, callouts, FAQs, and image alt text.",
        "Return only the requested JSON object.",
      ].join("\n"),
      input: JSON.stringify({
        targetLocale: metadata.locale,
        sourcePath: metadata.sourcePath,
        markdown: protectTranslationText(markdown).text,
      }),
      text: {
        format: createResponseFormat(
          "translated_insight",
          markdownResponseSchema,
        ),
      },
    },
  };
}

function requireApiKey() {
  const key = process.env.OPENAI_TRANSLATION_API_KEY?.trim();
  if (!key) throw new Error("OPENAI_TRANSLATION_API_KEY is required");
  return key;
}

async function openAiFetch(pathname, init = {}) {
  const response = await fetch(`${API_BASE_URL}${pathname}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${requireApiKey()}`,
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(
      `OpenAI API ${init.method ?? "GET"} ${pathname} failed: ${response.status} ${await response.text()}`,
    );
  }
  return response;
}

async function openAiJson(pathname, init = {}) {
  return (await openAiFetch(pathname, init)).json();
}

async function listBatches() {
  const batches = [];
  const cursors = new Set();
  let after = null;
  do {
    const result = await openAiJson(
      `/batches?limit=100${after ? `&after=${encodeURIComponent(after)}` : ""}`,
    );
    if (!Array.isArray(result.data)) throw new Error("Invalid Batch listing");
    batches.push(...result.data);
    if (!result.has_more) return batches;
    after = result.last_id ?? result.data.at(-1)?.id;
    if (
      !/^batch_[A-Za-z0-9_-]{1,100}$/u.test(after ?? "") ||
      cursors.has(after)
    )
      throw new Error("Invalid Batch listing pagination");
    cursors.add(after);
  } while (after);
  return batches;
}

function isOurBatch(batch) {
  return batch?.metadata?.[BATCH_METADATA_KEY] === BATCH_METADATA_VALUE;
}

function isReusableBatch(batch, sourceHash) {
  return (
    isOurBatch(batch) &&
    batch.metadata?.source_hash === sourceHash &&
    !["failed", "expired", "cancelled"].includes(batch.status)
  );
}

function areTranslationsCurrent(sourceHash) {
  const statePath = "src/i18n/translation-state.json";
  if (!existsSync(statePath)) return false;
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  return (
    Object.keys(state.pendingContent ?? {}).length === 0 &&
    state.sourceHash === sourceHash &&
    Array.isArray(state.locales) &&
    translatedLocales.every((locale) => state.locales.includes(locale))
  );
}

async function uploadBatchInput(input) {
  const form = new FormData();
  form.set("purpose", "batch");
  form.set(
    "file",
    new Blob([input], { type: "application/jsonl" }),
    "acecore-systems-translation.jsonl",
  );
  return (await openAiFetch("/files", { method: "POST", body: form })).json();
}

export async function createBatch(
  inputFileId,
  sourceHash,
  sourceCommit,
  metadata = {},
  route = getTranslationRoute(),
) {
  return openAiJson("/batches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input_file_id: inputFileId,
      endpoint: BATCH_ENDPOINT,
      completion_window: "24h",
      metadata: {
        [BATCH_METADATA_KEY]: BATCH_METADATA_VALUE,
        repository:
          process.env.GITHUB_REPOSITORY ?? "acecore-systems/acecore-systems",
        source_hash: sourceHash,
        source_commit: sourceCommit,
        ...metadata,
        requested_model: route.model,
        requested_effort: route.effort,
        ...(route.policyRevision !== undefined
          ? { requested_policy_revision: route.policyRevision }
          : {}),
      },
    }),
  });
}

function githubHeaders() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) return null;
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function githubRequest(pathname, init = {}) {
  const repository = process.env.GITHUB_REPOSITORY?.trim();
  const headers = githubHeaders();
  if (!repository || !headers) return null;
  const response = await fetch(
    `https://api.github.com/repos/${repository}${pathname}`,
    {
      ...init,
      headers: { ...headers, ...(init.headers ?? {}) },
    },
  );
  if (!response.ok) {
    throw new Error(
      `GitHub API ${init.method ?? "GET"} ${pathname} failed: ${response.status} ${await response.text()}`,
    );
  }
  return response.status === 204 ? null : response.json();
}

export function getSourceMarker(sourceHash) {
  return `${SOURCE_MARKER_PREFIX}${sourceHash}${SOURCE_MARKER_SUFFIX}`;
}

export function getSourceHashFromPullRequestBody(body) {
  if (typeof body !== "string") return null;
  const match = body.match(
    /<!-- openai-translation-source:([a-f0-9]{64}) -->/u,
  );
  return match?.[1] ?? null;
}

export function isTranslationPullRequestCurrent(body, currentSourceHash) {
  return getSourceHashFromPullRequestBody(body) === currentSourceHash;
}

async function closeStalePullRequests(currentSourceHash) {
  const pulls = await githubRequest("/pulls?state=open&per_page=100");
  if (!Array.isArray(pulls)) return [];
  for (const pull of pulls) {
    const marker = getSourceHashFromPullRequestBody(pull.body);
    if (
      typeof pull?.head?.ref !== "string" ||
      !pull.head.ref.startsWith("translation/openai/") ||
      !marker ||
      marker === currentSourceHash
    ) {
      continue;
    }
    await githubRequest(`/pulls/${pull.number}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state: "closed" }),
    });
    console.log(`Closed stale OpenAI translation PR #${pull.number}.`);
  }
  return pulls;
}

export function pendingTranslationSourcePaths(root, state) {
  const pendingInsights = validatePendingInsights(root, state);
  const pendingArticles = pendingArticleRevisions(root, state, pendingInsights);
  return [
    ...new Set([
      ...getPendingContentSourcePaths(state),
      ...pendingFixedRevisionPaths(root, state),
      ...pendingArticles.keys(),
      ...pendingSourceOverrides(root, pendingArticles).keys(),
      ...Object.keys(pendingInsights).map(
        (slug) => `src/content/insights/${slug}.md`,
      ),
    ]),
  ].sort();
}

function localesAwaitingTranslation(path, state) {
  const slug = path.match(/^src\/content\/insights\/([^/]+)\.md$/u)?.[1];
  return (slug && state.pendingInsights?.[slug]?.locales) || translatedLocales;
}

// Read historical data, never import or execute a source file from Git history.
export function historicalInterface(text) {
  const source = text.match(/^  ja: (\{[\s\S]*?^  \}),/mu)?.[1];
  if (!source) throw Error("Cannot identify ja interface");
  const categories = text.match(
    /export const contactCategoryValues = (\{[\s\S]*?^\}) as const/mu,
  )?.[1];
  const labels = categories ? parse(categories) : {};
  return parse(
    source.replace(
      /: contactCategoryValues\.(\w+),/gu,
      (_, key) => ": " + JSON.stringify(labels[key]) + ",",
    ),
  );
}

const historyCache = new Map();
function previousSource(sourcePath, digest) {
  if (!digest) return null;
  const key = JSON.stringify([process.cwd(), sourcePath, digest]);
  if (historyCache.has(key)) return historyCache.get(key);
  for (const sha of runGit([
    "log",
    "-100",
    "--diff-filter=AM",
    "--format=%H",
    "--",
    sourcePath,
  ])
    .split("\n")
    .filter(Boolean)) {
    const text = execFileSync("git", ["show", sha + ":" + sourcePath], {
      encoding: "utf8",
    }).replaceAll("\r\n", "\n");
    const value = sourcePath.endsWith(".ts") ? historicalInterface(text) : text;
    if (
      hashText(typeof value === "string" ? value : JSON.stringify(value)) ===
      digest
    ) {
      const source = sourcePath.endsWith(".json") ? JSON.parse(value) : value;
      historyCache.set(key, source);
      return source;
    }
  }
  throw Error("Cannot verify translation baseline for " + sourcePath);
}

export function structuredPlan(previous, target, source, omitStable) {
  const options = { omitStable };
  const entries = [],
    kept = new Map();
  const index = (value) =>
    new Map(listTextEntries(value, [], options).map((e) => [e.id, e.source]));
  const old = index(previous),
    localized = index(target);
  for (const e of listTextEntries(source, [], options)) {
    if (e.source === old.get(e.id) && localized.has(e.id))
      kept.set(e.id, localized.get(e.id));
    else entries.push(e);
  }
  return {
    entries,
    render(map) {
      return buildTranslatedValue(source, new Map([...kept, ...map]), [], {
        ...options,
        kept,
      });
    },
  };
}

function makePlan(
  metadata,
  readers,
  state = JSON.parse(readFileSync("src/i18n/translation-state.json", "utf8")),
) {
  const { sourcePath, locale, kind } = metadata;
  const article = kind === "insight";
  const baseline =
    state.translationBaseline?.[article ? "insights" : "fixed"]?.[sourcePath];
  const source = article
    ? normalizeText(readers.readFile(sourcePath, "utf8"))
    : readers.getSourceValue(sourcePath);
  const previous = previousSource(sourcePath, baseline?.source);
  let target = null;
  if (article) {
    const file = path.join(
      "src/content/insights",
      locale,
      path.basename(sourcePath),
    );
    if (existsSync(file)) {
      if (!previous)
        throw Error("Missing baseline for existing translation " + file);
      target = normalizeText(readers.readFile(file, "utf8"));
    }
  } else if (kind === "content") {
    const file = "src/i18n/content/" + locale + ".json";
    if (existsSync(file))
      target = sourceTargetPaths
        .get(sourcePath)
        .reduce(
          (value, k) => value?.[k],
          JSON.parse(readers.readFile(file, "utf8")),
        );
  } else target = (kind === "ui" ? ui : contactFormCopy)[locale];
  const plan = article
    ? insightPlan(previous, target, source)
    : structuredPlan(previous, target, source, kind === "content");
  const digest = hashText(
    JSON.stringify([baseline?.source, target, plan.entries]),
  );
  if (metadata.delta !== undefined && metadata.delta !== digest)
    throw Error("Translation delta changed since submission");
  return { ...plan, digest, locale };
}

export function createDeltaRequest(
  metadata,
  plan,
  route = getTranslationRoute(),
) {
  const request = entriesRequest(
    { ...metadata, delta: plan.digest },
    plan.entries,
    route,
  );
  request.body.instructions +=
    "\nEach id is an independent field or Markdown block. Keep Markdown syntax, headings, list indentation and all link destinations exactly. Return only the requested ids.";
  return request;
}

function translationRows(output) {
  if (output.response?.status_code !== 200) return [];
  try {
    const data = parseJsonResponse(output.response.body);
    return Array.isArray(data.translations) ? data.translations : [];
  } catch {
    return [];
  }
}
export function inspectEntries(plan, rows) {
  const valid = new Map(),
    invalid = [],
    reasons = [],
    raw = [];
  const byId = new Map();
  for (const row of rows) {
    if (!row || typeof row.id !== "string") continue;
    byId.set(row.id, byId.has(row.id) ? null : row.text);
  }
  for (const e of plan.entries) {
    const text = byId.get(e.id);
    try {
      if (typeof text !== "string" || (!text.trim() && e.source.trim()))
        throw Error("empty translation");
      const value = restoreTranslationText(e.source, text, e.id);
      assertProtectedTokens(e.source, value, e.id);
      const visible = value.replace(/`[^`\n]+`/gu, "");
      const untranslated =
        plan.locale === "zh-cn"
          ? /[\p{Script=Hiragana}\p{Script=Katakana}]/u
          : /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
      if (untranslated.test(visible)) throw Error("Untranslated text");
      if (
        e.id.startsWith("/frontmatter/") &&
        JSON.stringify(markdownLinkTargets(e.source)) !==
          JSON.stringify(markdownLinkTargets(value))
      )
        throw Error("Frontmatter links changed");
      if (e.id.startsWith("/body/")) {
        if (
          JSON.stringify(markdownLinkTargets(e.source)) !==
            JSON.stringify(markdownLinkTargets(value)) ||
          fencedCodeBlocks(value).length ||
          /^---[ \t]*$/mu.test(value) ||
          /^(?:#{1,6} |>|- )/u.exec(value)?.[0] !==
            /^(?:#{1,6} |>|- )/u.exec(e.source)?.[0]
        )
          throw Error("Markdown changed");
      }
      valid.set(e.id, value);
      raw.push({ id: e.id, text });
    } catch (error) {
      const reason = error.message.replace(e.id + ": ", "");
      reasons.push({
        id: e.id,
        reason: /^[a-zA-Z ]{1,80}$/u.test(reason)
          ? reason
          : "validation failed",
      });
      invalid.push(e);
    }
  }
  return { valid, invalid, raw, reasons };
}

function applyDelta(metadata, output, pendingFiles, readers) {
  const plan = readers.delta?.(metadata) ?? makePlan(metadata, readers);
  const rows = translationRows(output);
  const { valid, invalid, reasons } = inspectEntries(plan, rows);
  if (invalid.length || valid.size !== rows.length)
    throw Error(
      "Invalid translation entries: " +
        reasons.map((e) => e.id + " (" + e.reason + ")").join(","),
    );
  const value = plan.render(valid);
  if (metadata.kind === "insight") {
    const file = path.join(
      "src/content/insights",
      metadata.locale,
      path.basename(metadata.sourcePath),
    );
    pendingFiles.set(file, value);
  } else if (metadata.kind === "content") {
    const file = "src/i18n/content/" + metadata.locale + ".json";
    const target = JSON.parse(
      pendingFiles.get(file) ?? readers.readFile(file, "utf8"),
    );
    setAtPath(target, sourceTargetPaths.get(metadata.sourcePath), value);
    pendingFiles.set(file, JSON.stringify(target, null, 2) + "\n");
  } else {
    const file = metadata.sourcePath;
    pendingFiles.set(
      file,
      replaceLocaleObject(
        pendingFiles.get(file) ?? readers.readFile(file, "utf8"),
        metadata.locale,
        value,
      ),
    );
  }
}

function resultLine(custom_id, translations) {
  return {
    custom_id,
    response: {
      status_code: 200,
      body: {
        output: [{ content: [{ text: JSON.stringify({ translations }) }] }],
      },
    },
  };
}

function planSources(sourcePaths, state, sourceHash, route) {
  const requests = [],
    local = [];
  for (const sourcePath of sourcePaths) {
    const insight = /^src\/content\/insights\/([^/]+)\.md$/u.test(sourcePath);
    for (const locale of localesAwaitingTranslation(sourcePath, state)) {
      const metadata = {
        version: 1,
        kind: insight
          ? "insight"
          : sourcePath === "src/i18n/ui.ts"
            ? "ui"
            : sourcePath === "src/i18n/contact-form.ts"
              ? "contact"
              : "content",
        locale,
        sourcePath,
        sourceHash,
      };
      const plan = makePlan(
        metadata,
        { readFile: readFileSync, getSourceValue },
        state,
      );
      if (plan.entries.length)
        requests.push(createDeltaRequest(metadata, plan, route));
      else
        local.push(
          resultLine(encodeMetadata({ ...metadata, delta: plan.digest }), []),
        );
    }
  }
  return { requests, local };
}

export function rebindRevision(custom, sourceHash) {
  const metadata = decodeMetadata(custom);
  if (!metadata.delta) throw Error("Missing Meta delta");
  return encodeMetadata({ ...metadata, sourceHash });
}

// Keep submitted payloads and receipt hashes intact. Rebuild only standalone
// editorial fields from local sources after verifying provider responses.
const editorialLabels = new Map([
  ["en", ["Verified on", "Related article"]],
  ["zh-cn", ["验证日期", "相关文章"]],
  ["es", ["Fecha de verificación", "Artículo relacionado"]],
  ["pt", ["Data de verificação", "Artigo relacionado"]],
  ["fr", ["Date de vérification", "Article associé"]],
  ["ko", ["확인일", "관련 글"]],
  ["de", ["Geprüft am", "Verwandter Artikel"]],
  ["ru", ["Дата проверки", "Статья по теме"]],
]);

function editorialText(source, locale) {
  const labels = editorialLabels.get(locale);
  if (!labels) return;
  const date = /^確認日　(\d{4})年(\d{1,2})月(\d{1,2})日$/u.exec(source);
  if (date) {
    const [year, month, day] = date.slice(1).map(Number);
    const value = new Date(Date.UTC(year, month - 1, day));
    if (
      value.getUTCFullYear() !== year ||
      value.getUTCMonth() + 1 !== month ||
      value.getUTCDate() !== day
    )
      return;
    const tokens = [...protectTranslationText(source).tokens.keys()];
    return labels[0] + ": " + tokens.join("-");
  }
  const link =
    /^関連記事　\[[^\[\]\r\n]+\]\((\/insights\/([a-z][a-z0-9-]*)\/)\)$/u.exec(
      source,
    );
  if (!link || protectTranslationText(source).tokens.size) return;
  const file = path.join("src/content/insights", locale, link[2] + ".md");
  if (!existsSync(file)) return;
  const title = getScalar(readFileSync(file, "utf8"), "title")?.trim();
  if (!title || /[\\[\]\x60*_<>{}\d\r\n]/u.test(title)) return;
  return labels[1] + ": [" + title + "](" + link[1] + ")";
}

// Record the type of residue without logging the provider text. This is a
// diagnostic only, never a reason to exempt a string from the validators.
export function residueKind(source, text) {
  const runs = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu;
  const examples = new Set(
    [...source.matchAll(/「([^」]+)」/gu)].flatMap(
      (m) => m[1].match(runs) ?? [],
    ),
  );
  const residues = text.match(runs) ?? [];
  return residues.length && residues.every((s) => examples.has(s))
    ? "quoted-example-only"
    : "other-residue";
}

export function restoreEditorialRows(plan, rows, sourcePath) {
  const expected = new Set(plan.entries.map((e) => e.id));
  if (!rows.length || rows.some((row) => !expected.delete(row?.id)))
    return rows;
  const { valid, invalid, reasons } = inspectEntries(plan, rows);
  if (!valid.size || !invalid.length) return rows;
  const restored = new Map(rows.map((row) => [row.id, row]));
  for (const [index, entry] of invalid.entries()) {
    const reviewed =
      reasons[index]?.reason === "Untranslated text"
        ? reviewedInsightText(sourcePath, plan.locale, entry)
        : undefined;
    const text =
      reviewed ??
      (entry.id.startsWith("/body/")
        ? editorialText(entry.source, plan.locale)
        : undefined);
    if (!text) continue;
    const row = { id: entry.id, text };
    if (inspectEntries({ ...plan, entries: [entry] }, [row]).valid.size) {
      const reason = reviewed
        ? residueKind(entry.source, restored.get(entry.id).text)
        : "editorial";
      restored.set(entry.id, row);
      console.log(
        reviewed ? "Restored reviewed field:" : "Restored editorial field:",
        plan.locale,
        sourcePath ?? "",
        entry.id,
        reason,
      );
    }
  }
  return [...restored.values()];
}

// A partial PR keeps the original source hash and every receipt. Once it has
// landed, never run an old delta against the newly translated file. Until it
// lands, the paths are still pending, so the exact same PR can be recovered.
function partialPendingPaths(ledger) {
  const { parent, releasedPaths, reviewParent } = ledger;
  if (
    !releasedPaths?.length ||
    reviewParent !== hashText(JSON.stringify(parent))
  )
    return null;
  const state = JSON.parse(
    readFileSync("src/i18n/translation-state.json", "utf8"),
  );
  return new Set(pendingTranslationSourcePaths(process.cwd(), state));
}

function remainingGroup(ledger, group) {
  const { releasedPaths } = ledger;
  const pending = partialPendingPaths(ledger);
  if (!pending) return group;
  const entries = group.entries.filter(({ custom }) => {
    const metadata = decodeMetadata(custom);
    assertRetryIdentity(metadata, ledger.sourceHash);
    return (
      !releasedPaths.includes(metadata.sourcePath) ||
      pending.has(metadata.sourcePath)
    );
  });
  if (entries.length === group.entries.length) return group;
  if (group === ledger.retry) {
    const digest = (rows) =>
      hashText(
        JSON.stringify(
          rows
            .map(({ custom }) => translationIdentity(decodeMetadata(custom)))
            .sort(),
        ),
      );
    // Verify the complete immutable retry before reducing it to pending rows.
    if (
      ledger.reviewRetry !== hashText(JSON.stringify(group)) ||
      digest(group.entries) !== group.retryHash
    )
      throw Error("Changed retry after partial publication");
    return { ...group, entries, retryHash: digest(entries) };
  }
  return { ...group, entries };
}

async function pollParent(ledger, key) {
  const outputs = await pollGroup(
    remainingGroup(ledger, ledger.parent),
    key,
    fetch,
    (custom, prior) => {
      const metadata = decodeMetadata(custom);
      assertRetryIdentity(metadata, ledger.sourceHash);
      const plan = makePlan(metadata, {
        readFile: readFileSync,
        getSourceValue,
      });
      return {
        request: createDeltaRequest(metadata, plan, metaRoute()),
        custom: rebindRevision(custom, prior),
      };
    },
  );
  return (
    outputs?.map((output) => {
      const metadata = decodeMetadata(output.custom_id);
      if (metadata.kind !== "insight" || !metadata.delta) return output;
      assertRetryIdentity(metadata, ledger.sourceHash);
      const rows = translationRows(output);
      if (!rows.length) return output;
      const plan = makePlan(metadata, {
        readFile: readFileSync,
        getSourceValue,
      });
      const restored = restoreEditorialRows(plan, rows, metadata.sourcePath);
      return restored === rows
        ? output
        : resultLine(output.custom_id, restored);
    }) ?? null
  );
}

function currentStore(sourceHash) {
  const store = gitLedger(sourceHash, runGit(["rev-parse", "HEAD"]));
  store.rebind = rebindRevision;
  store.history = function* () {
    const head = store.snapshot;
    if (!head) return;
    // Actions checks out all refs, but the journal may advance during the debounce.
    if (!tryRunGit(["rev-parse", "--quiet", "--verify", head + "^{commit}"]))
      runGit(["fetch", "--quiet", "--no-tags", "origin", head]);
    const files = runGit([
      "log",
      "--format=",
      "--name-only",
      "--diff-filter=A",
      head,
      "--",
      ".translation-meta",
    ]);
    for (const file of new Set(files.split(/\s+/u))) {
      const hash = /^\.translation-meta\/([a-f0-9]{64})\.json$/u.exec(
        file,
      )?.[1];
      if (!hash || hash === sourceHash) continue;
      const ledger = JSON.parse(runGit(["show", head + ":" + file]));
      if (ledger.version !== 1 || ledger.sourceHash !== hash || !ledger.parent)
        throw Error("Invalid historical Meta ledger");
      yield ledger;
    }
  };
  return store;
}

export function heldForReview(ledger, event) {
  return (
    event === "schedule" &&
    (!ledger.retry ||
      ledger.reviewRetry === hashText(JSON.stringify(ledger.retry))) &&
    ledger.reviewParent === hashText(JSON.stringify(ledger.parent))
  );
}

class RepairBudgetError extends Error {}
class RejectedRetryEntries extends Error {
  #combined;
  constructor(message, combined) {
    super(message);
    this.#combined = combined;
  }
  get combined() {
    return this.#combined;
  }
}

async function recordReview(store, ledger, ready = []) {
  const next = {
    ...ledger,
    reviewParent: hashText(JSON.stringify(ledger.parent)),
    ...(ledger.retry
      ? { reviewRetry: hashText(JSON.stringify(ledger.retry)) }
      : {}),
    ...(ready.length
      ? {
          releasedPaths: [
            ...new Set([...(ledger.releasedPaths ?? []), ...ready]),
          ].sort(),
        }
      : {}),
  };
  if (JSON.stringify(next) !== JSON.stringify(ledger)) await store.save(next);
}

export async function checkRepairBudget(
  original,
  plan,
  store,
  ledger,
  isolate,
) {
  try {
    assertAutomaticRepair(original, plan);
  } catch (error) {
    if (!(error instanceof RepairBudgetError)) throw error;
    const partial = isolate?.();
    if (partial) return partial;
    if (isolate || error.message === "Automatic repair limit exceeded")
      await recordReview(store, ledger);
    throw error;
  }
}

// Scheduled collection may repair isolated validation errors once. Unreadable
// responses, full-file replacements and larger incidents require manual review.
export function assertAutomaticRepair(original, plan) {
  if (
    plan.originalCount !== original.length ||
    plan.partialCount !== plan.requests.length
  )
    throw new RepairBudgetError(
      "Automatic repair requires a readable partial result",
    );
  let count = 0;
  for (const request of plan.requests) {
    const input = JSON.parse(request.body.input);
    const failed = new Set(input.entries.map((e) => e.id));
    if (!decodeMetadata(request.custom_id).delta || !failed.size)
      throw new RepairBudgetError(
        "Automatic repair requires a readable partial result",
      );
    count += failed.size;
  }
  if (count > 10 || plan.requests.length > 10)
    throw new RepairBudgetError("Automatic repair limit exceeded");
}

export async function retryMeta(options, store) {
  const sourceHash = calculateTranslationSourceHash(process.cwd());
  if (
    options.batchId !== groupId(sourceHash) ||
    areTranslationsCurrent(sourceHash)
  )
    throw Error("Stale Meta group");
  if (options.expectedPlanPath || options.receiptPath || options.planPath)
    throw Error("Legacy retry files are not supported for Meta groups");
  const key = process.env.META_TRANSLATION_API_KEY;
  if (!key) throw Error("META_TRANSLATION_API_KEY is required");
  store ??= currentStore(sourceHash);
  const ledger = await store.read();
  if (ledger?.parent.id !== options.batchId) throw Error("Missing Meta parent");
  const outputs = await pollParent(ledger, key);
  if (!outputs) throw Error("Meta parent is pending");
  const plan = planBatchRetry(outputs, sourceHash, undefined, metaRoute());
  for (const failure of plan.failures)
    console.log("Meta validation:", failure.error);
  console.log(
    "Meta retry requests:",
    plan.requests.length,
    "retained:",
    plan.retainedCount,
  );
  if (options.dryRun || !plan.requests.length) return;
  if (plan.requests.length > (options.maxRetryRequests ?? 10))
    throw Error("Meta retry request limit exceeded");
  await submitGroup(
    store,
    ledger,
    sourceHash,
    plan.requests,
    key,
    plan.identitiesHash,
  );
}

export async function submitBatch(options, store) {
  const eventBase = options.base ?? process.env.GITHUB_EVENT_BEFORE ?? null;
  const base = eventBase === ZERO_SHA ? null : eventBase;
  const state = JSON.parse(
    readFileSync("src/i18n/translation-state.json", "utf8"),
  );
  const sourcePaths = [
    ...new Set([
      ...listChangedSourcePaths(base, options.head),
      ...pendingTranslationSourcePaths(process.cwd(), state),
    ]),
  ].sort();
  if (sourcePaths.length === 0) {
    console.log("No Japanese Systems source changes detected.");
    return;
  }

  const sourceHash = calculateTranslationSourceHash(process.cwd());
  await closeStalePullRequests(sourceHash);
  if (areTranslationsCurrent(sourceHash)) {
    console.log("Translations are already current; no Batch is needed.");
    return;
  }
  const existing = (
    process.env.OPENAI_TRANSLATION_API_KEY ? await listBatches() : []
  ).find((batch) => isReusableBatch(batch, sourceHash));
  if (existing) {
    console.log(
      `A Batch for current sourceHash already exists: ${existing.id} (${existing.status}).`,
    );
    return;
  }

  const { requests } = planSources(sourcePaths, state, sourceHash, metaRoute());
  if (!requests.length) {
    console.log("No translatable source strings were found.");
    return;
  }
  const key = process.env.META_TRANSLATION_API_KEY;
  if (!key)
    throw Error("META_TRANSLATION_API_KEY is required; no automatic fallback");
  store ??= currentStore(sourceHash);
  const ledger = await store.read();
  const id = await submitGroup(store, ledger, sourceHash, requests, key);
  console.log("Meta translation group", id, "requests:", requests.length);
  writeOutput("batch_id", id);
}

function getResponseText(body) {
  if (typeof body?.output_text === "string") return body.output_text;
  const texts = [];
  for (const item of body?.output ?? []) {
    for (const content of item?.content ?? []) {
      if (typeof content?.text === "string") texts.push(content.text);
    }
  }
  if (texts.length === 0) throw new Error("Responses output text is missing");
  return texts.join("");
}

function parseJsonResponse(body) {
  const parsed = JSON.parse(getResponseText(body));
  if (!isRecord(parsed))
    throw new Error("Translation response must be an object");
  return parsed;
}

function parseTranslationMap(
  response,
  source,
  { omitStable = false, protectionVersion } = {},
) {
  if (!Array.isArray(response.translations)) {
    throw new Error("Translation response.translations must be an array");
  }
  const translations = new Map();
  for (const value of response.translations) {
    if (
      !isRecord(value) ||
      typeof value.id !== "string" ||
      typeof value.text !== "string" ||
      translations.has(value.id)
    ) {
      throw new Error("Translation response contains an invalid entry");
    }
    translations.set(value.id, value.text);
  }
  const entries = listTextEntries(source, [], { omitStable });
  const expected = new Set(entries.map((entry) => entry.id));
  if (translations.size !== expected.size) {
    throw new Error("Translation response has an unexpected entry count");
  }
  for (const id of expected) {
    if (!translations.has(id)) throw new Error(`Missing translation for ${id}`);
  }
  if (protectionVersion === 1) {
    for (const entry of entries) {
      translations.set(
        entry.id,
        restoreTranslationText(
          entry.source,
          translations.get(entry.id),
          `Translation ${entry.id}`,
        ),
      );
    }
  }
  return translations;
}

function matches(value, expression) {
  return [...value.matchAll(expression)].map((match) => match[0]).sort();
}

function assertProtectedTokens(source, translated, label) {
  for (const [name, expression] of [
    ["placeholder", /\{[A-Za-z0-9_.-]+\}/gu],
    ["inline code", /`[^`\r\n]+`/gu],
    ["URL", /https:\/\/[^\s<>"')\]]+/gu],
    ["numeric value", /\d+(?:[.,]\d+)*/gu],
  ]) {
    if (
      JSON.stringify(matches(source, expression)) !==
      JSON.stringify(matches(translated, expression))
    ) {
      throw new Error(`${label}: ${name} changed`);
    }
  }
}

const OMIT = Symbol("omit");

function buildTranslatedValue(
  value,
  translations,
  segments = [],
  options = {},
) {
  const key = segments.at(-1) ?? "";
  if (options.omitStable && isStableKey(key)) return OMIT;
  if (typeof value === "string") {
    const id = toJsonPointer(segments);
    const translated = translations.get(id);
    if (typeof translated !== "string") {
      throw new Error(`Missing translated value for ${id}`);
    }
    if (!options.kept?.has(id))
      assertProtectedTokens(value, translated, `Translation ${id}`);
    return translated;
  }
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((child, index) => {
      const translated = buildTranslatedValue(
        child,
        translations,
        [...segments, String(index)],
        options,
      );
      if (translated === OMIT) {
        throw new Error("Stable values cannot be array entries");
      }
      return translated;
    });
  }
  const result = {};
  for (const [key, child] of Object.entries(value)) {
    const translated = buildTranslatedValue(
      child,
      translations,
      [...segments, key],
      options,
    );
    if (translated !== OMIT) result[key] = translated;
  }
  return result;
}

function setAtPath(root, segments, value) {
  let cursor = root;
  for (const [index, segment] of segments.entries()) {
    if (index === segments.length - 1) {
      cursor[segment] = value;
      return;
    }
    if (!isRecord(cursor[segment])) cursor[segment] = {};
    cursor = cursor[segment];
  }
}

function writeFileIfChanged(filePath, content) {
  const previous = existsSync(filePath) ? readFileSync(filePath, "utf8") : null;
  if (previous === content) return false;
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content);
  return true;
}

function prepareContentTranslation(metadata, response, pendingFiles, readers) {
  const source = readers.getSourceValue(metadata.sourcePath);
  const translations = parseTranslationMap(response, source, {
    omitStable: true,
    protectionVersion: metadata.protectionVersion,
  });
  const translated = buildTranslatedValue(source, translations, [], {
    omitStable: true,
  });
  const targetPath = sourceTargetPaths.get(metadata.sourcePath);
  if (!targetPath)
    throw new Error(`Unknown content source: ${metadata.sourcePath}`);
  const filePath = `src/i18n/content/${metadata.locale}.json`;
  const target = JSON.parse(
    pendingFiles.get(filePath) ?? readers.readFile(filePath, "utf8"),
  );
  setAtPath(target, targetPath, translated);
  pendingFiles.set(filePath, `${JSON.stringify(target, null, 2)}\n`);
}

function findMatchingBrace(source, openingIndex) {
  let depth = 0;
  let quote = null;
  for (let index = openingIndex; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (character === "\\") {
        index += 1;
      } else if (character === quote) {
        quote = null;
      }
      continue;
    }
    if (character === '"' || character === "'" || character === "`") {
      quote = character;
    } else if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  throw new Error("Could not find a matching locale object brace");
}

export function replaceLocaleObject(source, locale, value) {
  const escapedLocale = locale.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const expression = new RegExp(
    `^\\s*(?:${escapedLocale}|["']${escapedLocale}["'])\\s*:\\s*\\{`,
    "mu",
  );
  const match = expression.exec(source);
  if (!match || match.index === undefined) {
    throw new Error(`Could not locate ${locale} locale object`);
  }
  const opening = source.indexOf("{", match.index);
  const closing = findMatchingBrace(source, opening);
  return `${source.slice(0, opening)}${JSON.stringify(value, null, 2)}${source.slice(closing + 1)}`;
}

function prepareInterfaceTranslation(
  metadata,
  response,
  pendingFiles,
  readers,
) {
  const source = readers.getSourceValue(metadata.sourcePath);
  const translations = parseTranslationMap(response, source, {
    protectionVersion: metadata.protectionVersion,
  });
  const translated = buildTranslatedValue(source, translations);
  const current =
    pendingFiles.get(metadata.sourcePath) ??
    readers.readFile(metadata.sourcePath, "utf8");
  pendingFiles.set(
    metadata.sourcePath,
    replaceLocaleObject(current, metadata.locale, translated),
  );
}

function getScalar(markdown, key) {
  const frontmatter = markdown.split(/^---\s*$/mu)[1] ?? "";
  const match = frontmatter.match(new RegExp(`^${key}:\\s*(.*?)\\s*$`, "mu"));
  return match?.[1]?.replace(/^(['"])(.*)\1$/u, "$2") ?? null;
}

function markdownLinkTargets(markdown) {
  // These ranges are already checked byte-for-byte. In particular, an
  // intentionally incomplete link inside code must not consume later prose.
  const maskCode = (code) => code.replace(/[^\n]/gu, " ");
  for (const block of fencedCodeBlocks(markdown)) {
    markdown = markdown.replace(block, maskCode);
  }
  markdown = markdown.replace(/`[^`\r\n]+`/gu, maskCode);

  const targets = [];
  const whitespace = /[ \t\n]/u;
  for (const match of markdown.matchAll(/\]\(/gu)) {
    let index = match.index + 2;
    while (whitespace.test(markdown[index] ?? "")) index += 1;
    let target;
    if (markdown[index] === "<") {
      const start = ++index;
      while (index < markdown.length && !/[<>\n]/u.test(markdown[index])) {
        index += markdown[index] === "\\" ? 2 : 1;
      }
      if (markdown[index] !== ">") continue;
      target = markdown.slice(start, index++);
    } else {
      const start = index;
      let depth = 0;
      while (index < markdown.length) {
        const character = markdown[index];
        if (/[\s<>\u0000-\u001f]/u.test(character)) break;
        if (character === "\\") {
          index += 2;
          continue;
        }
        if (character === "(") depth += 1;
        if (character === ")") {
          if (depth === 0) break;
          depth -= 1;
        }
        index += 1;
      }
      if (depth !== 0) continue;
      target = markdown.slice(start, index);
    }

    const destinationEnd = index;
    while (whitespace.test(markdown[index] ?? "")) index += 1;
    if (markdown[index] !== ")") {
      // A title is translatable, but it must be a real quoted/parenthesized
      // title. Arbitrary prose after a broken destination is not a link.
      const opening = markdown[index];
      if (index === destinationEnd || !['"', "'", "("].includes(opening)) {
        continue;
      }
      const closing = opening === "(" ? ")" : opening;
      index += 1;
      while (index < markdown.length && markdown[index] !== closing) {
        if (opening === "(" && markdown[index] === "(") break;
        index += markdown[index] === "\\" ? 2 : 1;
      }
      if (markdown[index] !== closing) continue;
      index += 1;
      while (whitespace.test(markdown[index] ?? "")) index += 1;
      if (markdown[index] !== ")") continue;
    }
    targets.push(target);
  }
  return targets.sort();
}

export function validateInsightTranslation(
  source,
  translated,
  label = "Translated Insight",
) {
  source = normalizeText(source);
  const output = normalizeText(translated);
  if (!output.startsWith("---\n")) {
    throw new Error("Translated Insight must include YAML frontmatter");
  }
  for (const field of [
    "author",
    "date",
    "lastUpdated",
    "image",
    "uploadedImage",
  ]) {
    if (getScalar(source, field) !== getScalar(output, field)) {
      throw new Error(`Translated Insight changed stable ${field}`);
    }
  }
  if (
    (source.match(/```/gu)?.length ?? 0) !==
    (output.match(/```/gu)?.length ?? 0)
  ) {
    throw new Error("Translated Insight changed fenced code delimiters");
  }
  if (
    JSON.stringify(fencedCodeBlocks(source)) !==
    JSON.stringify(fencedCodeBlocks(output))
  ) {
    throw new Error(`${label}: fenced code changed`);
  }
  assertProtectedTokens(source, output, label);
  const sourceTargets = JSON.stringify(markdownLinkTargets(source));
  const outputTargets = JSON.stringify(markdownLinkTargets(output));
  if (sourceTargets !== outputTargets) {
    throw new Error(
      "Translated Insight changed Markdown link destinations: " +
        `expected ${sourceTargets.slice(0, 500)}; actual ${outputTargets.slice(0, 500)}`,
    );
  }
  return output.endsWith("\n") ? output : `${output}\n`;
}

function prepareInsightTranslation(metadata, response, pendingFiles, readers) {
  if (typeof response.markdown !== "string") {
    throw new Error("Insight response.markdown must be a string");
  }
  const source = readers.readFile(metadata.sourcePath, "utf8");
  const label = `Translated Insight (${metadata.locale}: ${metadata.sourcePath})`;
  const translated = validateInsightTranslation(
    source,
    metadata.protectionVersion === 1
      ? restoreTranslationText(source, response.markdown, label)
      : response.markdown,
    label,
  );
  const slug = path.basename(metadata.sourcePath);
  pendingFiles.set(
    path.join("src/content/insights", metadata.locale, slug),
    translated,
  );
}

export function prepareBatchTranslations(
  outputLines,
  currentSourceHash,
  readers = { getSourceValue, readFile: readFileSync },
) {
  const pendingFiles = new Map();
  const seen = new Set();
  for (const output of outputLines) {
    if (!output.response || output.response.status_code !== 200) {
      throw new Error("Batch contains a failed request");
    }
    const metadata = decodeMetadata(output.custom_id);
    const label = `${metadata.locale}: ${metadata.sourcePath}`;
    try {
      if (metadata.sourceHash !== currentSourceHash) {
        throw new Error("Batch contains an old sourceHash");
      }
      const identity = JSON.stringify([
        metadata.kind,
        metadata.locale,
        metadata.sourcePath,
      ]);
      if (seen.has(identity))
        throw new Error("Batch contains a duplicate result");
      seen.add(identity);
      if (metadata.delta !== undefined) {
        assertRetryIdentity(metadata, currentSourceHash);
        applyDelta(metadata, output, pendingFiles, readers);
        continue;
      }
      const response = parseJsonResponse(output.response.body);
      if (metadata.kind === "content") {
        prepareContentTranslation(metadata, response, pendingFiles, readers);
      } else if (metadata.kind === "insight") {
        prepareInsightTranslation(metadata, response, pendingFiles, readers);
      } else {
        prepareInterfaceTranslation(metadata, response, pendingFiles, readers);
      }
    } catch (error) {
      throw new Error(`${label}: ${error.message}`, { cause: error });
    }
  }
  return pendingFiles;
}

export function applyBatchTranslations(
  outputLines,
  currentSourceHash,
  {
    getSourceValue: readSource = getSourceValue,
    readFile = readFileSync,
    writeFile = writeFileIfChanged,
  } = {},
) {
  const pendingFiles = prepareBatchTranslations(
    outputLines,
    currentSourceHash,
    {
      getSourceValue: readSource,
      readFile,
    },
  );
  let hasChanges = false;
  for (const [filePath, content] of pendingFiles) {
    hasChanges = writeFile(filePath, content) || hasChanges;
  }
  return hasChanges;
}

function parseOutputLines(value) {
  return value
    .split(/\r?\n/gu)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function translationIdentity(metadata) {
  return JSON.stringify([metadata.kind, metadata.locale, metadata.sourcePath]);
}

function assertRetryIdentity(metadata, sourceHash) {
  const expectedKind = /^src\/content\/insights\/[^/]+\.md$/u.test(
    metadata.sourcePath,
  )
    ? "insight"
    : metadata.sourcePath === "src/i18n/ui.ts"
      ? "ui"
      : metadata.sourcePath === "src/i18n/contact-form.ts"
        ? "contact"
        : "content";
  if (
    metadata.sourceHash !== sourceHash ||
    metadata.kind !== expectedKind ||
    !translatedLocales.includes(metadata.locale) ||
    !isJapaneseSourcePath(metadata.sourcePath) ||
    (metadata.kind === "insight" &&
      !translationSourcePaths.includes(metadata.sourcePath))
  ) {
    throw new Error("Retry contains an unexpected source identity");
  }
}

// Revalidate every original result. Valid responses remain in the parent output
// file; only invalid request identities can be regenerated by an explicit retry.
function inspectBatchRetry(outputLines, sourceHash, readers) {
  const seen = new Set();
  const invalid = [];
  for (const output of outputLines) {
    const metadata = decodeMetadata(output.custom_id);
    assertRetryIdentity(metadata, sourceHash);
    const identity = translationIdentity(metadata);
    if (seen.has(identity))
      throw new Error("Retry parent contains a duplicate result");
    seen.add(identity);
    try {
      prepareBatchTranslations([output], sourceHash, readers);
    } catch (error) {
      let partial;
      if (metadata.delta !== undefined) {
        const plan = readers.delta?.(metadata) ?? makePlan(metadata, readers);
        const { invalid: entries, raw } = inspectEntries(
          plan,
          translationRows(output),
        );
        if (!entries.length) throw error;
        partial = { ...plan, entries, raw };
      }
      invalid.push({
        metadata,
        identity,
        partial,
        error: error.message.slice(0, 1000),
      });
    }
  }
  return invalid;
}

export function planBatchRetry(
  outputLines,
  sourceHash,
  readers = { getSourceValue, readFile: readFileSync },
  route = getTranslationRoute(),
) {
  const invalid = inspectBatchRetry(outputLines, sourceHash, readers);
  const requests = invalid.map(({ metadata, partial }) => {
    if (partial) {
      const request = createDeltaRequest(metadata, partial, route);
      if (route.model === "muse-ember-1.1")
        request.body.instructions +=
          "\nRepair only these rejected entries. Count every numbered marker separately, even if a value repeats. Preserve the exact destination of Markdown links, including the leading and trailing slash. Translate the visible label.";
      return request;
    }
    const source =
      metadata.kind === "insight"
        ? readers.readFile(metadata.sourcePath, "utf8")
        : readers.getSourceValue(metadata.sourcePath);
    const request =
      metadata.kind === "insight"
        ? createInsightRequest(metadata, source, route)
        : createStructuredRequest(metadata, source, route);
    if (!request) throw new Error("Retry source has no translatable strings");
    request.body.instructions +=
      "\nA prior response failed immutable-token validation. Preserve every supplied token exactly once, including list and heading numbers. Never surround tokens with backticks or spell numbers out. Do not add digits outside the supplied tokens.";
    return request;
  });
  const identities = invalid.map(({ identity }) => identity).sort();
  return {
    requests,
    identities,
    identitiesHash: hashText(JSON.stringify(identities)),
    requestPayloadHash: hashText(
      requests.map((request) => JSON.stringify(request)).join("\n") + "\n",
    ),
    partialCount: invalid.filter((f) => f.partial?.raw.length).length,
    originalCount: outputLines.length,
    retainedCount: outputLines.length - requests.length,
    failures: invalid.map(({ identity, error }) => ({ identity, error })),
  };
}

function writeRetryJson(filePath, value, { exclusive = false } = {}) {
  if (!filePath) return;
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, {
    flag: exclusive ? "wx" : "w",
  });
}

export function assertRetryPlan(expected, actual) {
  for (const key of [
    "version",
    "state",
    "repository",
    "batchId",
    "outputFileId",
    "sourceHash",
    "sourceCommit",
    "originalCount",
    "invalidCount",
    "retainedCount",
    "identitiesHash",
    "requestPayloadHash",
    "identities",
  ]) {
    if (JSON.stringify(expected?.[key]) !== JSON.stringify(actual[key]))
      throw new Error(`Retry plan changed: ${key}; no new Batch submitted`);
  }
  if (actual.state !== "planned")
    throw new Error("Expected retry plan is not actionable");
}

export function mergeBatchRetry(
  parentOutputs,
  retryOutputs,
  sourceHash,
  expectedIdentitiesHash,
  readers = { getSourceValue, readFile: readFileSync },
) {
  const failures = inspectBatchRetry(parentOutputs, sourceHash, readers);
  const identities = failures.map(({ identity }) => identity).sort();
  if (
    hashText(JSON.stringify(identities)) !== expectedIdentitiesHash ||
    retryOutputs.length !== identities.length
  ) {
    throw new Error(
      "Retry result set does not match the original invalid requests",
    );
  }
  const expected = new Set(identities);
  const replacements = new Map();
  const rejected = [];
  for (const output of retryOutputs) {
    const metadata = decodeMetadata(output.custom_id);
    assertRetryIdentity(metadata, sourceHash);
    const identity = translationIdentity(metadata);
    if (!expected.delete(identity))
      throw new Error("Retry contains an unexpected or duplicate result");
    const failure = failures.find((x) => x.identity === identity);
    if (failure.partial) {
      if (metadata.delta !== failure.metadata.delta)
        throw Error("Retry delta changed");
      const rows = translationRows(output);
      const { invalid, raw, reasons } = inspectEntries(failure.partial, rows);
      if (invalid.length || raw.length !== rows.length) {
        rejected.push(
          "Retry entries differ from failed set: " +
            metadata.locale +
            " " +
            metadata.sourcePath +
            " " +
            reasons.map((e) => e.id + " (" + e.reason + ")").join(","),
        );
        continue;
      }
      replacements.set(
        identity,
        resultLine(output.custom_id, [...failure.partial.raw, ...raw]),
      );
    } else replacements.set(identity, output);
  }
  const combined = parentOutputs.map(
    (output) =>
      replacements.get(translationIdentity(decodeMetadata(output.custom_id))) ??
      output,
  );
  if (rejected.length) {
    // No writes here. A rejected identity keeps its original result so the
    // collector can revalidate the complete set and isolate only those files.
    throw new RejectedRetryEntries(rejected.join("\n"), combined);
  }
  // This is still a read-only preparation. Nothing is written unless the entire
  // combined original batch passes the existing strict validators.
  prepareBatchTranslations(combined, sourceHash, readers);
  return combined;
}

export function assertRetryBatch(
  batch,
  sourceHash,
  { parentId = null, repository = "acecore-systems/acecore-systems" } = {},
) {
  const counts = batch?.request_counts;
  if (
    !isOurBatch(batch) ||
    batch.metadata?.repository !== repository ||
    batch.metadata?.source_hash !== sourceHash ||
    batch.status !== "completed" ||
    !/^batch_[A-Za-z0-9_-]{1,100}$/u.test(batch.id ?? "") ||
    !counts ||
    !Number.isSafeInteger(counts.total) ||
    counts.total <= 0 ||
    !Number.isSafeInteger(counts.completed) ||
    counts.completed < 0 ||
    !Number.isSafeInteger(counts.failed) ||
    counts.failed < 0 ||
    counts.completed + counts.failed !== counts.total ||
    (counts.failed !== 0 && (parentId || !batch.error_file_id)) ||
    (parentId
      ? batch.id === parentId || batch.metadata?.retry_of !== parentId
      : Boolean(batch.metadata?.retry_of))
  ) {
    throw new Error(
      "Retry batch metadata, completion, or parent relationship is invalid",
    );
  }
  if (parentId && !/^batch_[A-Za-z0-9_-]{1,100}$/u.test(parentId))
    throw new Error("Retry parent ID is invalid");
}

export function findExistingRetry(
  batches,
  parentId,
  sourceHash,
  repository = "acecore-systems/acecore-systems",
) {
  return (
    batches.find(
      (batch) =>
        isOurBatch(batch) &&
        batch.id !== parentId &&
        batch.metadata?.repository === repository &&
        batch.metadata?.source_hash === sourceHash &&
        batch.metadata?.retry_of === parentId,
    ) ?? null
  );
}

function assertRetryLink(batch) {
  if (
    !/^batch_[A-Za-z0-9_-]{1,100}$/u.test(batch.id ?? "") ||
    !/^batch_[A-Za-z0-9_-]{1,100}$/u.test(batch.metadata?.retry_of ?? "") ||
    batch.id === batch.metadata.retry_of ||
    !/^[a-f0-9]{64}$/u.test(batch.metadata.retry_identities_hash ?? "") ||
    !/^(?:[1-9]|1[0-9]|20)$/u.test(batch.metadata.retry_request_count ?? "")
  ) {
    throw new Error(
      "Translation retry metadata is invalid; recovery needs attention",
    );
  }
  if (["failed", "expired", "cancelled"].includes(batch.status)) {
    throw new Error(
      `Translation retry ${batch.id} is ${batch.status}; recovery needs attention`,
    );
  }
  if (
    ![
      "validating",
      "in_progress",
      "finalizing",
      "cancelling",
      "completed",
    ].includes(batch.status)
  )
    throw new Error(
      "Translation retry status is invalid; recovery needs attention",
    );
}

export async function retryBatch(options) {
  const maxRetryRequests = options.maxRetryRequests ?? 10;
  if (
    !Number.isInteger(maxRetryRequests) ||
    maxRetryRequests < 1 ||
    maxRetryRequests > 20
  )
    throw new Error("max-retry-requests must be an integer from 1 to 20");
  const sourceHash = calculateTranslationSourceHash(process.cwd());
  const sourceCommit = runGit(["rev-parse", "HEAD"]);
  const repository =
    process.env.GITHUB_REPOSITORY ?? "acecore-systems/acecore-systems";
  const expectedPlan = options.expectedPlanPath
    ? JSON.parse(readFileSync(options.expectedPlanPath, "utf8"))
    : null;
  if (expectedPlan && (!options.receiptPath || options.dryRun))
    throw new Error("A guarded retry requires a live receipt-path");
  if (options.receiptPath && existsSync(options.receiptPath))
    throw new Error(
      "Retry receipt already exists; do not resend automatically",
    );
  if (
    expectedPlan &&
    (expectedPlan.version !== 1 ||
      expectedPlan.state !== "planned" ||
      expectedPlan.repository !== repository ||
      expectedPlan.batchId !== options.batchId ||
      expectedPlan.sourceHash !== sourceHash ||
      expectedPlan.sourceCommit !== sourceCommit)
  )
    throw new Error(
      "Retry plan source or parent changed; no new Batch submitted",
    );
  const parent = await openAiJson(
    `/batches/${encodeURIComponent(options.batchId)}`,
  );
  if (parent.id !== options.batchId)
    throw new Error("Retry parent ID does not match the requested batch");
  assertRetryBatch(parent, sourceHash, { repository });
  const existing = findExistingRetry(
    await listBatches(),
    parent.id,
    sourceHash,
    repository,
  );
  if (existing) {
    assertRetryLink(existing);
    if (
      expectedPlan &&
      (existing.metadata.retry_identities_hash !==
        expectedPlan.identitiesHash ||
        existing.metadata.retry_request_count !==
          String(expectedPlan.invalidCount))
    )
      throw new Error("Existing retry does not match the expected plan");
    const report = {
      version: 1,
      state: "existing_retry",
      repository,
      batchId: parent.id,
      sourceHash,
      sourceCommit,
      retryBatchId: existing.id,
      retryStatus: existing.status,
    };
    writeRetryJson(options.planPath, report);
    writeRetryJson(options.receiptPath, report, { exclusive: true });
    console.log(
      `Retry for ${parent.id} already exists: ${existing.id} (${existing.status}); no new requests submitted.`,
    );
    return report;
  }
  const outputs = await getBatchOutput(parent);
  if (outputs.length !== parent.request_counts.total)
    throw new Error("Retry parent output count is incomplete");
  const savedRoute = getSavedTranslationRoute(parent.metadata);
  const route =
    savedRoute.model === "gpt-6.1-terra" ? getTranslationRoute() : savedRoute;
  const plan = planBatchRetry(outputs, sourceHash, undefined, route);
  const report = {
    version: 1,
    state: plan.requests.length ? "planned" : "no_retry_needed",
    repository,
    batchId: parent.id,
    outputFileId: parent.output_file_id,
    sourceHash,
    sourceCommit,
    originalCount: plan.originalCount,
    invalidCount: plan.requests.length,
    retainedCount: plan.retainedCount,
    identities: plan.identities,
    identitiesHash: plan.identitiesHash,
    requestPayloadHash: plan.requestPayloadHash,
    failures: plan.failures,
  };
  writeRetryJson(options.planPath, report);
  if (expectedPlan) assertRetryPlan(expectedPlan, report);
  if (plan.requests.length === 0) {
    console.log(
      "The original batch now passes validation; no retry is needed.",
    );
    return report;
  }
  console.log(
    `Retry plan for ${parent.id}: ${plan.requests.length} invalid requests; ${plan.retainedCount} original results retained.`,
  );
  if (options.dryRun) {
    console.log("Dry run only; no input file uploaded or new Batch created.");
    return report;
  }
  if (plan.requests.length > maxRetryRequests)
    throw new Error(
      `Explicit retry is limited to ${maxRetryRequests} invalid requests; no new batch submitted`,
    );
  if (expectedPlan) {
    const main = await githubRequest("/git/ref/heads/main");
    if (main?.object?.sha !== sourceCommit)
      throw new Error(
        "Current main moved or could not be verified; no new Batch submitted",
      );
  }
  const receipt = {
    version: 1,
    state: "attempting",
    phase: "before_upload",
    repository,
    batchId: parent.id,
    sourceHash,
    sourceCommit,
    identitiesHash: plan.identitiesHash,
    requestPayloadHash: plan.requestPayloadHash,
    requestCount: plan.requests.length,
    retainedCount: plan.retainedCount,
    requestedModel: route.model,
    requestedEffort: route.effort,
  };
  writeRetryJson(options.receiptPath, receipt, { exclusive: true });
  let retry;
  try {
    const inputFile = await uploadBatchInput(
      `${plan.requests.map((request) => JSON.stringify(request)).join("\n")}\n`,
    );
    if (!/^file[-_][A-Za-z0-9_-]{1,100}$/u.test(inputFile.id ?? ""))
      throw new Error("Upload receipt has no file ID");
    receipt.inputFileId = inputFile.id;
    receipt.phase = "before_batch_create";
    writeRetryJson(options.receiptPath, receipt);
    retry = await createBatch(
      inputFile.id,
      sourceHash,
      sourceCommit,
      {
        retry_of: parent.id,
        retry_identities_hash: plan.identitiesHash,
        request_payload_sha256: plan.requestPayloadHash,
        retry_request_count: String(plan.requests.length),
      },
      route,
    );
    receipt.retryBatchId = /^batch_[A-Za-z0-9_-]{1,100}$/u.test(retry.id ?? "")
      ? retry.id
      : null;
    assertRetryLink(retry);
    if (
      retry.input_file_id !== inputFile.id ||
      retry.metadata.repository !== repository ||
      retry.metadata.source_hash !== sourceHash ||
      retry.metadata.source_commit !== sourceCommit ||
      retry.metadata.retry_of !== parent.id ||
      retry.metadata.retry_identities_hash !== plan.identitiesHash ||
      retry.metadata.request_payload_sha256 !== plan.requestPayloadHash ||
      retry.metadata.requested_model !== route.model ||
      retry.metadata.requested_effort !== route.effort ||
      retry.metadata.requested_policy_revision !== route.policyRevision ||
      retry.metadata.retry_request_count !== String(plan.requests.length)
    )
      throw new Error("Batch creation receipt does not match the retry plan");
    receipt.state = "submitted";
    receipt.phase = "batch_received";
    receipt.retryStatus = retry.status;
    writeRetryJson(options.receiptPath, receipt);
  } catch {
    receipt.state = "unknown";
    receipt.error = "submission_response_unconfirmed";
    writeRetryJson(options.receiptPath, receipt);
    throw new Error(
      "Retry submission outcome needs review; do not resend automatically",
    );
  }
  console.log(
    `Submitted retry ${retry.id}: ${plan.requests.length} invalid requests; ${plan.retainedCount} original results retained from ${parent.id}.`,
  );
  writeOutput("batch_id", retry.id);
  return receipt;
}

async function getBatchOutput(batch) {
  const ids = [
    batch.output_file_id,
    batch.request_counts?.failed && batch.error_file_id,
  ].filter(Boolean);
  if (!ids.length) throw Error("Batch has no output");
  const lines = [];
  for (const id of ids) {
    const response = await openAiFetch(
      "/files/" + encodeURIComponent(id) + "/content",
    );
    lines.push(...parseOutputLines(await response.text()));
  }
  return lines;
}

export function selectCompletedBatch(
  batches,
  processedBatches,
  {
    currentSourceHash,
    translationsCurrent = true,
    publishedBatchIds = new Set(),
    repository = "acecore-systems/acecore-systems",
  } = {},
) {
  const superseded = new Set();
  for (const batch of batches) {
    if (
      !isOurBatch(batch) ||
      batch.metadata?.repository !== repository ||
      batch.metadata?.source_hash !== currentSourceHash ||
      !batch.metadata?.retry_of
    )
      continue;
    assertRetryLink(batch);
    const parent = batches.find(
      (candidate) => candidate.id === batch.metadata.retry_of,
    );
    if (parent?.metadata?.retry_of)
      throw new Error("Nested translation retry is not supported");
    superseded.add(batch.metadata.retry_of);
  }
  return (
    [...batches]
      .filter((batch) => {
        const counts = batch.request_counts;
        const previouslyStaleResult =
          !translationsCurrent &&
          batch.metadata?.source_hash === currentSourceHash &&
          counts?.total > 0 &&
          counts.completed === counts.total &&
          counts.failed === 0;
        return (
          isOurBatch(batch) &&
          batch.status === "completed" &&
          !superseded.has(batch.id) &&
          !publishedBatchIds.has(batch.id) &&
          (!processedBatches.has(batch.id) || previouslyStaleResult)
        );
      })
      .sort(
        (left, right) => (left.created_at ?? 0) - (right.created_at ?? 0),
      )[0] ?? null
  );
}

function makePullRequestBody(batchId, sourceHash, deferred = []) {
  return [
    `${BATCH_MARKER_PREFIX}${batchId}${BATCH_MARKER_SUFFIX}`,
    getSourceMarker(sourceHash),
    "",
    "## 概要",
    batchId.startsWith("local_")
      ? "- 翻訳文の変更がない差分を既存訳から復元しました。"
      : batchId.startsWith("meta-")
        ? "- Meta Responses で日本語原稿の変更箇所を翻訳しました。"
        : "- OpenAI Batchで最新の日本語 source を翻訳しました。",
    "- sourceHash が現在の source と一致する結果だけを含めています。",
    ...(deferred.length
      ? [
          "- 必要な言語の検証が完了した原稿だけを反映します。次の原稿は手動確認待ちです。",
          ...deferred.map((file) => "  - " + file),
        ]
      : []),
    "",
    "## 確認",
    "- CI と必須checkが成功すると、squashで自動マージされます。",
  ].join("\n");
}

function writeOutput(key, value) {
  if (process.env.GITHUB_OUTPUT) {
    writeFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`, {
      flag: "a",
    });
  }
}

function writeMarker(batchId) {
  const directory = process.env.RUNNER_TEMP ?? ".tmp";
  mkdirSync(directory, { recursive: true });
  const markerPath = path.join(
    directory,
    `openai-translation-processed-${batchId}.txt`,
  );
  writeFileSync(markerPath, `${batchId}\n`);
  return markerPath;
}

function writeCollectedOutputs({ batchId, hasChanges, bodyPath, processed }) {
  writeOutput("batch_id", batchId ?? "");
  writeOutput("has_changes", hasChanges ? "true" : "false");
  writeOutput("body_path", bodyPath ?? "");
  writeOutput("processed_batch_id", processed ? batchId : "");
  if (processed && batchId) writeOutput("marker_path", writeMarker(batchId));
}

export function assertPendingTranslationCoverage(
  lines,
  sourcePaths,
  state = {},
) {
  if (!sourcePaths.length) return;
  const included = new Set(
    lines.map((line) => {
      const { locale, sourcePath } = decodeMetadata(line.custom_id);
      return `${sourcePath}:${locale}`;
    }),
  );
  for (const path of sourcePaths) {
    for (const locale of localesAwaitingTranslation(path, state)) {
      if (!included.has(`${path}:${locale}`)) {
        throw new Error(
          `Pending source missing from Batch result: ${path} (${locale})`,
        );
      }
    }
  }
}

// Isolation is allowed only for a known validation failure. Never suppress
// transport, identity, receipt, stale source or missing-coverage errors.
function partitionInsights(original, plan, sourceHash) {
  const state = JSON.parse(
    readFileSync("src/i18n/translation-state.json", "utf8"),
  );
  const paths = pendingTranslationSourcePaths(process.cwd(), state);
  const { local } = planSources(paths, state, sourceHash, metaRoute());
  const all = [...original, ...local];
  assertPendingTranslationCoverage(all, paths, state);
  const rejected = new Set(
    plan.requests.map(({ custom_id }) => decodeMetadata(custom_id).sourcePath),
  );
  const deferred = [...rejected].sort();
  const ready = paths.filter((file) => !rejected.has(file));
  if (
    !ready.length ||
    !deferred.length ||
    deferred.some(
      (file) =>
        !paths.includes(file) ||
        !/^src\/content\/insights\/[^/]+\.md$/u.test(file),
    )
  )
    return null;
  const selected = all.filter(({ custom_id }) =>
    ready.includes(decodeMetadata(custom_id).sourcePath),
  );
  assertPendingTranslationCoverage(selected, ready, state);
  prepareBatchTranslations(selected, sourceHash);
  console.warn(
    "::warning::Translation review required for " +
      deferred.join(", ") +
      ". Collecting only complete sources: " +
      ready.join(", "),
  );
  return { ready, deferred, selected };
}

// For a held revision, keep both the previous source and its existing localized
// baseline. A brand new Insight is already excluded by pendingInsights.
export function deferredSourceOverrides(state, deferred) {
  const overrides = new Map();
  if (!deferred.length) return overrides;
  const initial = state.pendingInsights ?? {};
  for (const file of deferred) {
    const slug = /^src\/content\/insights\/([^/]+)\.md$/u.exec(file)?.[1];
    if (!slug || !translationSourcePaths.includes(file))
      throw Error("Unexpected deferred Insight");
    if (Object.hasOwn(initial, slug)) continue;
    const prior = assertHeldArticleUnchanged(process.cwd(), state, file);
    overrides.set(file, previousSource(file, prior));
  }
  return overrides;
}

export async function collectBatch(options, store) {
  const currentSourceHash = calculateTranslationSourceHash(process.cwd());
  const translationsCurrent = areTranslationsCurrent(currentSourceHash);
  const pulls = await closeStalePullRequests(currentSourceHash);
  const publishedBatchIds = new Set(
    pulls
      .filter((pull) =>
        isTranslationPullRequestCurrent(pull.body, currentSourceHash),
      )
      .map(
        (pull) => pull?.head?.ref?.match(/^translation\/openai\/(.+)$/u)?.[1],
      )
      .filter(Boolean),
  );
  let batch = selectCompletedBatch(
    process.env.OPENAI_TRANSLATION_API_KEY ? await listBatches() : [],
    options.processedBatches,
    { currentSourceHash, translationsCurrent, publishedBatchIds },
  );
  let localOnly, metaResults, partial;
  const metaId = groupId(currentSourceHash);
  if (
    !batch &&
    !translationsCurrent &&
    process.env.META_TRANSLATION_API_KEY &&
    !publishedBatchIds.has(metaId) &&
    ![...publishedBatchIds].some((id) => id?.startsWith(metaId + "-partial-"))
  ) {
    store ??= currentStore(currentSourceHash);
    const ledger = await store.read();
    if (ledger) {
      if (ledger.parent.id !== metaId) throw Error("Stale Meta group");
      const key = process.env.META_TRANSLATION_API_KEY;
      const pending = partialPendingPaths(ledger);
      if (
        heldForReview(ledger, process.env.GITHUB_EVENT_NAME) &&
        !ledger.releasedPaths?.some((file) => pending?.has(file))
      ) {
        console.warn(
          "::warning::Meta repair awaits manual review. Parent unchanged; not processed.",
          metaId,
        );
        return;
      }
      const original = await pollParent(ledger, key);
      if (!original) return console.log("Meta translations pending", metaId);
      if (!ledger.retry) {
        const plan = planBatchRetry(
          original,
          currentSourceHash,
          undefined,
          metaRoute(),
        );
        if (plan.requests.length) {
          for (const failure of plan.failures)
            console.log("Meta validation:", failure.error);
          partial = await checkRepairBudget(original, plan, store, ledger, () =>
            partitionInsights(original, plan, currentSourceHash),
          );
          if (
            !partial &&
            process.env.META_AUTO_REPAIR === "true" &&
            !heldForReview(ledger, "schedule")
          ) {
            const state = JSON.parse(
              readFileSync("src/i18n/translation-state.json", "utf8"),
            );
            const paths = pendingTranslationSourcePaths(process.cwd(), state);
            const { local } = planSources(
              paths,
              state,
              currentSourceHash,
              metaRoute(),
            );
            assertPendingTranslationCoverage(
              [...original, ...local],
              paths,
              state,
            );
            await submitGroup(
              store,
              ledger,
              currentSourceHash,
              plan.requests,
              key,
              plan.identitiesHash,
            );
            return console.log(
              "Meta repair submitted",
              metaId,
              plan.requests.length,
            );
          }
        }
      }
      if (ledger.retry) {
        if (ledger.retry.id !== metaId + "-retry")
          throw Error("Unexpected Meta retry group");
        let repair;
        const remaining = remainingGroup(ledger, ledger.retry);
        const fixes = await pollGroup(
          remaining,
          key,
          fetch,
          (custom, prior) => {
            repair ??= planBatchRetry(
              original,
              currentSourceHash,
              undefined,
              metaRoute(),
            );
            const request = repair.requests.find((r) => r.custom_id === custom);
            if (!request) throw Error("Missing Meta repair request");
            return { request, custom: rebindRevision(custom, prior) };
          },
        );
        if (!fixes) {
          if (ledger.retry.entries.some((e) => e.state !== "submitted"))
            throw Error(
              "Meta repair dispatch incomplete; reconcile before resuming",
            );
          return console.log("Meta retry pending", metaId);
        }
        try {
          metaResults = mergeBatchRetry(
            original,
            fixes,
            currentSourceHash,
            remaining.retryHash,
          );
        } catch (error) {
          if (!(error instanceof RejectedRetryEntries)) throw error;
          const unresolved = planBatchRetry(
            error.combined,
            currentSourceHash,
            undefined,
            metaRoute(),
          );
          partial = partitionInsights(
            error.combined,
            unresolved,
            currentSourceHash,
          );
          if (!partial) {
            await recordReview(store, ledger);
            throw error;
          }
        }
      } else metaResults = original;
      if (partial) {
        metaResults = partial.selected;
        await recordReview(store, ledger, partial.ready);
      }
      const total = metaResults.length;
      batch = {
        id: partial
          ? metaId + "-partial-" + hashText(JSON.stringify(partial.ready))
          : metaId,
        metadata: { source_hash: currentSourceHash },
        request_counts: { total, completed: total, failed: 0 },
      };
      console.log("Collecting Meta translation group", batch.id);
    }
  }
  if (!batch && !translationsCurrent) {
    const state = JSON.parse(
      readFileSync("src/i18n/translation-state.json", "utf8"),
    );
    const paths = pendingTranslationSourcePaths(process.cwd(), state);
    if (paths.length) {
      const plan = planSources(paths, state, currentSourceHash, metaRoute());
      const id = "local_" + currentSourceHash;
      if (
        !plan.requests.length &&
        plan.local.length &&
        !publishedBatchIds.has(id)
      ) {
        localOnly = plan.local;
        batch = {
          id,
          metadata: { source_hash: currentSourceHash },
          request_counts: {
            completed: localOnly.length,
            total: localOnly.length,
            failed: 0,
          },
        };
      }
    }
  }
  if (!batch) {
    console.log("No unprocessed completed OpenAI translation batches found.");
    writeCollectedOutputs({
      batchId: null,
      hasChanges: false,
      bodyPath: null,
      processed: false,
    });
    return;
  }

  if (translationsCurrent) {
    console.log(
      `Skipped OpenAI translation batch ${batch.id}; translations are already current.`,
    );
    writeCollectedOutputs({
      batchId: batch.id,
      hasChanges: false,
      bodyPath: null,
      processed: true,
    });
    return;
  }
  if (batch.metadata?.source_hash !== currentSourceHash) {
    console.log(`Discarded stale OpenAI translation batch ${batch.id}.`);
    writeCollectedOutputs({
      batchId: batch.id,
      hasChanges: false,
      bodyPath: null,
      processed: true,
    });
    return;
  }

  {
    const owner = (process.env.GITHUB_REPOSITORY ?? "").split("/")[0];
    const head = encodeURIComponent(`${owner}:translation/openai/${batch.id}`);
    const previousPulls = await githubRequest(
      `/pulls?state=all&head=${head}&per_page=100`,
    );
    if (
      !Array.isArray(previousPulls) &&
      (previousPulls !== null || options.processedBatches.has(batch.id))
    ) {
      throw new Error(
        "Cannot verify whether the processed Batch already has a translation PR",
      );
    }
    if (
      (previousPulls ?? []).some(
        (pull) =>
          pull?.head?.ref === `translation/openai/${batch.id}` &&
          isTranslationPullRequestCurrent(pull.body, currentSourceHash) &&
          (options.processedBatches.has(batch.id) ||
            (pull.state === "closed" &&
              Boolean(pull.merged_at) &&
              pull?.head?.repo?.full_name === process.env.GITHUB_REPOSITORY &&
              pull?.base?.ref === "main")),
      )
    ) {
      console.log(
        `Skipped Batch ${batch.id}; a matching translation PR already exists or was merged.`,
      );
      writeCollectedOutputs({
        batchId: batch.id,
        hasChanges: false,
        bodyPath: null,
        processed: true,
      });
      return;
    }
  }

  let outputLines = metaResults ?? localOnly ?? (await getBatchOutput(batch));
  const counts = batch.request_counts;
  if (
    !counts ||
    counts.failed !== 0 ||
    counts.completed !== counts.total ||
    outputLines.length !== counts.total
  ) {
    if (batch.metadata?.retry_of)
      throw new Error("Retry output is incomplete or contains failed requests");
    throw Error(
      "Incomplete Batch " +
        batch.id +
        " retained. Check its error file and run retry dry-run before submitting any requests.",
    );
  }
  let hasChanges;
  try {
    if (batch.metadata?.retry_of) {
      const repository =
        process.env.GITHUB_REPOSITORY ?? "acecore-systems/acecore-systems";
      const parentId = batch.metadata.retry_of;
      assertRetryBatch(batch, currentSourceHash, { parentId, repository });
      const parent = await openAiJson(
        `/batches/${encodeURIComponent(parentId)}`,
      );
      if (parent.id !== parentId)
        throw new Error("Retry parent ID does not match its link");
      assertRetryBatch(parent, currentSourceHash, { repository });
      const parentOutputs = await getBatchOutput(parent);
      if (
        parentOutputs.length !== parent.request_counts.total ||
        String(outputLines.length) !== batch.metadata.retry_request_count
      ) {
        throw new Error("Retry or parent output count is incomplete");
      }
      outputLines = mergeBatchRetry(
        parentOutputs,
        outputLines,
        currentSourceHash,
        batch.metadata.retry_identities_hash,
      );
    }
    const state = JSON.parse(
      readFileSync("src/i18n/translation-state.json", "utf8"),
    );
    if (
      !localOnly &&
      !partial &&
      outputLines.some((line) => decodeMetadata(line.custom_id).delta)
    ) {
      const paths = pendingTranslationSourcePaths(process.cwd(), state);
      const { local } = planSources(
        paths,
        state,
        currentSourceHash,
        metaResults ? metaRoute() : getTranslationRoute(),
      );
      outputLines.push(...local);
    }
    assertPendingTranslationCoverage(
      outputLines,
      partial?.ready ?? pendingTranslationSourcePaths(process.cwd(), state),
      state,
    );
    const translationsChanged = applyBatchTranslations(
      outputLines,
      currentSourceHash,
    );
    // Confirm a covered revision even when validated output preserves every existing word.
    hasChanges = translationsChanged || !translationsCurrent;
  } catch (error) {
    const directory = process.env.RUNNER_TEMP ?? ".tmp";
    mkdirSync(directory, { recursive: true });
    const reportPath = path.join(
      directory,
      `openai-translation-validation-${batch.id}.json`,
    );
    writeFileSync(
      reportPath,
      `${JSON.stringify({ batchId: batch.id, sourceHash: currentSourceHash, error: error.message }, null, 2)}\n`,
    );
    writeOutput("validation_report_path", reportPath);
    throw error;
  }
  const bodyPath = hasChanges
    ? path.join(
        process.env.RUNNER_TEMP ?? ".tmp",
        `openai-translation-${batch.id}.md`,
      )
    : null;
  if (bodyPath) {
    mkdirSync(path.dirname(bodyPath), { recursive: true });
    writeFileSync(
      bodyPath,
      makePullRequestBody(batch.id, currentSourceHash, partial?.deferred),
    );
    if (partial)
      writeOutput("deferred_insights", JSON.stringify(partial.deferred));
  }
  writeCollectedOutputs({
    batchId: batch.id,
    hasChanges,
    bodyPath,
    processed: true,
  });
  console.log(
    hasChanges
      ? `Applied current results from ${batch.id}.`
      : `No file changes from ${batch.id}.`,
  );
}

async function main(argv) {
  const options = parseArgs(argv);
  if (options.command === "submit") return submitBatch(options);
  if (options.command === "retry")
    return options.batchId.startsWith("meta-")
      ? retryMeta(options)
      : retryBatch(options);
  return collectBatch(options);
}

function isDirectExecution() {
  return (
    process.argv[1] &&
    path.resolve(process.argv[1]).toLowerCase() ===
      fileURLToPath(import.meta.url).toLowerCase()
  );
}

if (isDirectExecution()) {
  await main(process.argv.slice(2));
}
