import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import selection from "../config/ai-models.generated.json" with { type: "json" };

const responses = "https://api.meta.ai/v1/responses";
const branch = "translation/meta-journal";
const model = "muse-ember-1.1";
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const responseId = /^resp_[A-Za-z0-9_-]+$/u;
export function metaRoute() {
  const route = selection.features?.["acecore-systems.translation.background"];
  if (
    route?.provider !== "meta" ||
    route.api_model_id !== model ||
    route.profile !== "text.background" ||
    route.execution_mode !== "realtime" ||
    route.reasoning_effort !== "max"
  )
    throw Error("Unexpected Meta translation policy");
  return { model, effort: "max" };
}

// One small ledger per source revision. Store no article text, response body or API key.
// Compare-and-swap via the GitHub file blob SHA. A stale/conflicting write stops
// the run before it can issue a second POST. Reads are pinned to commits.
export function gitLedger(sourceHash, commit, env = process.env, send = fetch) {
  if (
    !/^[a-f0-9]{64}$/u.test(sourceHash) ||
    !/^[a-f0-9]{40}$/u.test(commit) ||
    env.GITHUB_REPOSITORY !== "acecore-systems/acecore-systems" ||
    !env.GITHUB_TOKEN
  )
    throw Error("Invalid translation journal configuration");
  const file = "/contents/.translation-meta/" + sourceHash + ".json";
  const api = (path, method = "GET", data) =>
    send("https://api.github.com/repos/" + env.GITHUB_REPOSITORY + path, {
      method,
      redirect: "error",
      headers: {
        Authorization: "Bearer " + env.GITHUB_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(30000),
    });
  let head, sha;
  return {
    get snapshot() {
      return head;
    },
    async read() {
      const ref = await api("/git/ref/heads/" + branch);
      if (ref.status === 404) return null;
      if (!ref.ok) throw Error("Cannot read translation journal ref");
      head = (await ref.json()).object?.sha;
      if (!/^[a-f0-9]{40}$/u.test(head))
        throw Error("Invalid translation journal ref");
      const r = await api(file + "?ref=" + head);
      if (r.status === 404) return null;
      if (!r.ok) throw Error("Cannot read translation journal");
      const data = await r.json();
      if (!data.content || !/^[a-f0-9]{40}$/u.test(data.sha))
        throw Error("Invalid translation journal");
      sha = data.sha;
      const ledger = JSON.parse(
        Buffer.from(data.content, "base64").toString("utf8"),
      );
      if (
        ledger?.version !== 1 ||
        ledger.sourceHash !== sourceHash ||
        !ledger.parent
      )
        throw Error("Mismatched translation journal");
      return ledger;
    },
    async save(value) {
      if (!head) {
        const r = await api("/git/refs", "POST", {
          ref: "refs/heads/" + branch,
          sha: commit,
        });
        if (!r.ok)
          throw Error("Journal ref creation failed; inspect before resuming");
        head = commit;
      }
      const r = await api(file, "PUT", {
        branch,
        sha,
        message: "翻訳処理の進行状態を記録",
        content: Buffer.from(JSON.stringify(value)).toString("base64"),
      });
      if (!r.ok)
        throw Error(
          "Translation journal write failed; inspect before resuming",
        );
      sha = (await r.json()).content?.sha;
      if (!/^[a-f0-9]{40}$/u.test(sha)) throw Error("Missing journal receipt");
    },
  };
}

export function groupId(sourceHash) {
  return "meta-" + sourceHash;
}
function prepare(request, group, effort = metaRoute().effort) {
  const body = {
    ...request.body,
    model,
    reasoning: { effort },
    background: true,
    store: true,
  };
  const key = hash([request.custom_id, body]);
  const payload = JSON.stringify({
    ...body,
    metadata: { translation_group: group, request_hash: key },
  });
  if (Buffer.byteLength(payload) > 1048576)
    throw Error("Meta background payload exceeds 1 MiB");
  return { payload, key, custom: request.custom_id };
}
function headers(key) {
  if (!key?.trim()) throw Error("META_TRANSLATION_API_KEY is required");
  return { Authorization: "Bearer " + key, "Content-Type": "application/json" };
}

// Rebind only the global revision. The old key must still match the exact
// payload (including locale, baseline digest, tokens, instructions and effort).
export function reusedReceipts(requests, history, name, rebind) {
  const found = new Map();
  for (const ledger of history) {
    const group = ledger[name];
    if (!group) continue;
    if (
      group.id !==
      groupId(ledger.sourceHash) + (name === "retry" ? "-retry" : "")
    )
      throw Error("Invalid historical translation group");
    const entries = new Map(group.entries.map((e) => [e.custom, e]));
    if (entries.size !== group.entries.length)
      throw Error("Duplicate historical translation entry");
    for (const request of requests) {
      if (found.has(request.custom_id)) continue;
      const custom = rebind(request.custom_id, ledger.sourceHash);
      const entry = entries.get(custom);
      // References are never chained. Look up the original request.
      if (!entry || entry.origin || entry.state === "queued") continue;
      const old = prepare({ ...request, custom_id: custom }, group.id);
      if (entry.key !== old.key) continue;
      if (entry.state !== "submitted" || !responseId.test(entry.id))
        throw Error(
          "Unknown historical Meta acceptance; reconcile before resuming",
        );
      found.set(request.custom_id, {
        state: "submitted",
        id: entry.id,
        origin: { group: group.id, key: entry.key },
      });
    }
  }
  return found;
}

export async function submitGroup(
  store,
  ledger,
  sourceHash,
  requests,
  key,
  retryHash = null,
  send = fetch,
) {
  const auth = headers(key);
  if (
    !requests.length ||
    new Set(requests.map((r) => r.custom_id)).size !== requests.length
  )
    throw Error("Empty or duplicate Meta request");
  const id = groupId(sourceHash) + (retryHash ? "-retry" : "");
  metaRoute();
  const name = retryHash ? "retry" : "parent";
  if (retryHash && !ledger?.parent) throw Error("Missing parent");
  const data = ledger ?? { version: 1, sourceHash };
  if (data.sourceHash !== sourceHash) throw Error("Stale ledger");
  // Resume only the exact payload matching the saved key of a pre-max job.
  const plan = requests.map((r, i) => {
    const next = prepare(r, id);
    const saved = data[name]?.entries[i]?.key;
    if (!saved || saved === next.key) return next;
    return prepare(r, id, "low");
  });
  if (!data[name]) {
    const reused = store.history
      ? reusedReceipts(requests, store.history(), name, store.rebind)
      : new Map();
    if (reused.size) console.log("Reused Meta receipts:", reused.size);
    data[name] = {
      id,
      retryHash,
      entries: plan.map(({ key, custom }) => ({
        key,
        custom,
        state: "queued",
        ...reused.get(custom),
      })),
    };
    await store.save(data);
  }
  const group = data[name];
  if (
    group.id !== id ||
    group.retryHash !== retryHash ||
    group.entries.length !== plan.length ||
    group.entries.some(
      (entry, i) =>
        entry.key !== plan[i].key || entry.custom !== plan[i].custom,
    )
  )
    throw Error("Meta translation plan changed; no automatic resend");
  for (const [i, entry] of group.entries.entries()) {
    if (entry.state === "submitted" && responseId.test(entry.id)) continue;
    if (entry.state !== "queued")
      throw Error("Unknown Meta acceptance; reconcile before resuming");
    // A timeout, crash, or lost receipt after this point must never trigger replay.
    entry.state = "dispatching";
    await store.save(data);
    const result = await send(responses, {
      method: "POST",
      headers: auth,
      body: plan[i].payload,
      redirect: "error",
      signal: AbortSignal.timeout(120000),
    });
    if (!result.ok) {
      if ([400, 401, 403, 404, 413, 422, 429].includes(result.status)) {
        entry.state = "queued";
        await store.save(data);
      }
      throw Error("Meta submission HTTP " + result.status);
    }
    const receipt = await result.json();
    if (
      !responseId.test(receipt.id) ||
      (receipt.model && receipt.model !== model)
    )
      throw Error("Invalid Meta receipt");
    entry.id = receipt.id;
    entry.state = "submitted";
    try {
      await store.save(data);
    } catch (error) {
      if (process.env.RUNNER_TEMP)
        appendFileSync(
          join(process.env.RUNNER_TEMP, "meta-translation-receipts.jsonl"),
          JSON.stringify({ group: id, key: entry.key, id: entry.id }) + "\n",
        );
      throw error;
    }
  }
  return id;
}

export async function pollGroup(group, key, send = fetch, verifyOrigin) {
  const auth = headers(key);
  if (
    !group?.entries?.length ||
    new Set(group.entries.map((e) => e.custom)).size !== group.entries.length
  )
    throw Error("Invalid Meta group");
  const outputs = [];
  for (const e of group.entries) {
    if (e.origin) {
      const prior = /^meta-([0-9a-f]{64})(-retry)?$/u.exec(e.origin.group);
      if (
        !prior ||
        Boolean(prior[2]) !== group.id.endsWith("-retry") ||
        !verifyOrigin
      )
        throw Error("Invalid Meta origin");
      const { request, custom } = verifyOrigin(e.custom, prior[1]);
      if (
        request.custom_id !== e.custom ||
        prepare(request, group.id).key !== e.key ||
        prepare({ ...request, custom_id: custom }, e.origin.group).key !==
          e.origin.key
      )
        throw Error("Reused Meta payload mismatch");
    }
    if (e.state === "queued") return null;
    if (e.state !== "submitted" || !responseId.test(e.id))
      throw Error("Unknown Meta acceptance; no automatic resend");
    const result = await send(responses + "/" + e.id, {
      headers: auth,
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!result.ok) throw Error("Meta poll HTTP " + result.status);
    const body = await result.json();
    if (
      body.id !== e.id ||
      body.model !== model ||
      body.metadata?.translation_group !== (e.origin?.group ?? group.id) ||
      body.metadata?.request_hash !== (e.origin?.key ?? e.key)
    )
      throw Error("Meta response identity mismatch");
    if (["queued", "in_progress"].includes(body.status)) return null;
    if (body.status === "completed")
      outputs.push({
        custom_id: e.custom,
        response: { status_code: 200, body },
      });
    else if (["failed", "cancelled", "incomplete"].includes(body.status))
      outputs.push({ custom_id: e.custom, error: { code: body.status } });
    else throw Error("Unknown Meta response status");
  }
  return outputs;
}
