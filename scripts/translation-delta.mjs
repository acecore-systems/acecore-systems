import { parse, stringify } from "yaml";
import { fencedCodeBlocks } from "./translation-protected-text.mjs";

// Keep fences atomic, even if they contain blank lines or headings.
function blocks(body) {
  const out = [];
  const prose = (text) =>
    out.push(
      ...text
        .replace(/^\n+|\n+$/gu, "")
        .split(/\n[ \t]*\n+/u)
        .filter((x) => x.trim()),
    );
  let start = 0;
  for (const fence of fencedCodeBlocks(body)) {
    const offset = body.indexOf(fence, start);
    prose(body.slice(start, offset));
    out.push(fence);
    start = offset + fence.length;
  }
  prose(body.slice(start));
  return out;
}
function article(text) {
  const match = /^---\n([\s\S]*?)\n---[ \t]*\n([\s\S]*)$/u.exec(
    text.replaceAll("\r\n", "\n"),
  );
  if (!match) throw Error("Expected Insight frontmatter");
  return { fields: parse(match[1]), body: blocks(match[2]) };
}
const shape = (text) =>
  text.match(/^(?:#{1,6}(?= )|>|```|~~~|\||- |---|\d+\. )/u)?.[0] ??
  "paragraph";

// Work on a copy of the published translation. Legacy localized editions can
// have shorter sections. Never replace their unmatched paragraphs wholesale.
function align(old, target) {
  const result = new Map();
  const pair = (i, j) => {
    if (shape(old[i]) === shape(target[j])) result.set(i, j);
  };
  const heads = (arr) => arr.flatMap((s, i) => (/^## /u.test(s) ? [i] : []));
  const a = heads(old),
    b = heads(target);
  const section = (i, end, j, stop) => {
    if (end - i === stop - j) {
      for (; i < end; i++, j++) pair(i, j);
    } else {
      // Only use the matching boundary, never guess a position in the middle.
      if (i < end && j < stop) pair(i, j);
      if (end - i > 1 && stop - j > 1) pair(end - 1, stop - 1);
    }
  };
  if (a.length === b.length) {
    let i = 0,
      j = 0;
    for (let k = 0; k <= a.length; k++) {
      const x = a[k] ?? old.length,
        y = b[k] ?? target.length;
      section(i, x, j, y);
      if (k < a.length) pair(x, y);
      i = x + 1;
      j = y + 1;
    }
  } else {
    section(0, a[0] ?? old.length, 0, b[0] ?? target.length);
    if (a.length && a[0] === b[0]) pair(a[0], b[0]);
    // Historical translations omitted later sections. Check heading anchors.
    for (let k = 0; k < Math.min(a.length, b.length); k++) {
      const terms = old[a[k]].match(/[a-zA-Z]{3,}/gu) ?? [];
      const anchors = new Set(
        terms.flatMap((t) => {
          const matches = b.filter((idx) => target[idx].includes(t));
          return matches.length === 1 ? matches : [];
        }),
      );
      if (anchors.size === 1) pair(a[k], [...anchors][0]);
    }
  }
  return result;
}

// Longest common subsequence gives insertion and deletion ranges without
// invalidating every subsequent paragraph when the introduction changes.
function edits(a, b) {
  if ((a.length + 1) * (b.length + 1) > 4000000)
    throw Error("Insight diff too large");
  const d = Array.from(
    { length: a.length + 1 },
    () => new Uint32Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      d[i][j] =
        a[i] === b[j]
          ? 1 + d[i + 1][j + 1]
          : Math.max(d[i + 1][j], d[i][j + 1]);
  let i = 0,
    j = 0;
  const changes = [];
  while (i < a.length || j < b.length) {
    if (i < a.length && a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    const start = i,
      from = j;
    while ((i < a.length || j < b.length) && a[i] !== b[j]) {
      if (i === a.length || (j < b.length && d[i][j + 1] > d[i + 1][j])) j++;
      else i++;
    }
    changes.push({ start, end: i, from, to: j });
  }
  return changes;
}

export function insightPlan(previous, target, source) {
  if (previous && source === previous && target)
    return { entries: [], render: () => target };
  const old = previous && target ? article(previous) : { fields: {}, body: [] };
  const existing = target ? article(target) : { fields: {}, body: [] };
  const next = article(source);
  const entries = [];
  function unit(id, value) {
    entries.push({ id, source: value });
    return (map) => {
      if (!map.has(id)) throw Error("Missing translation " + id);
      return map.get(id);
    };
  }
  const stable = new Set([
    "author",
    "date",
    "lastUpdated",
    "image",
    "uploadedImage",
    "href",
    "icon",
    "type",
    "variant",
    "accent",
    "articleKind",
    "slug",
    "id",
    "src",
    "url",
    "layout",
    "key",
  ]);
  function field(value, before, translated, id, key) {
    if (
      before !== undefined &&
      JSON.stringify(value) === JSON.stringify(before) &&
      !stable.has(key)
    )
      return () => translated;
    if (stable.has(key) || value == null) return () => value;
    if (typeof value === "string") {
      if (before === value && typeof translated === "string")
        return () => translated;
      if (
        !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(value)
      )
        return () => value;
      return unit(id, value);
    }
    if (typeof value !== "object") return () => value;
    const parts = Object.entries(value).map(([k, v]) => [
      k,
      field(v, before?.[k], translated?.[k], id + "/" + k, k),
    ]);
    return (map) =>
      Array.isArray(value)
        ? parts.map(([, fn]) => fn(map))
        : Object.fromEntries(parts.map(([k, fn]) => [k, fn(map)]));
  }
  const fields = field(
    next.fields,
    old.fields,
    existing.fields,
    "/frontmatter",
  );
  const positions = align(old.body, existing.body);
  const body = existing.body.map((text) => () => text);
  const changes = edits(old.body, next.body);
  for (const { start, end, from, to } of changes.reverse()) {
    if (
      end === start + 1 &&
      to === from + 1 &&
      /^(?:```|~~~)/u.test(old.body[start]) &&
      !positions.has(start)
    ) {
      const exact = existing.body.indexOf(old.body[start]);
      if (exact >= 0) positions.set(start, exact);
      else if (
        !existing.body.some((x) => x.includes("lastUpdated:")) &&
        old.body[start].replace(/^lastUpdated:.*$/mu, "") ===
          next.body[from].replace(/^lastUpdated:.*$/mu, "")
      )
        continue;
    }
    let at =
      start === old.body.length
        ? existing.body.length
        : (positions.get(start) ??
          (positions.has(start - 1)
            ? positions.get(start - 1) + 1
            : undefined));
    if (at === undefined && start === end && /^## /u.test(next.body[from]))
      at = existing.body.length;
    if (
      at === undefined ||
      old.body
        .slice(start, end)
        .some((_, i) => positions.get(start + i) !== at + i)
    ) {
      throw Error(
        "Ambiguous translation alignment at block " +
          start +
          "; review the localized edition",
      );
    }
    const added = next.body.slice(from, to).map((text, i) => {
      const original = old.body.indexOf(text);
      if (
        original >= 0 &&
        positions.has(original) &&
        old.body.lastIndexOf(text) === original
      )
        return () => existing.body[positions.get(original)];
      if (/^(?:```|~~~)/u.test(text) || !/\p{L}/u.test(text)) return () => text;
      return unit("/body/" + (from + i), text);
    });
    body.splice(at, end - start, ...added);
  }
  entries.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  return {
    entries,
    render(map) {
      // Astro reads unquoted ISO timestamps as Date objects. Keep strings
      // quoted whenever the downstream YAML 1.1 resolver would coerce them.
      const output =
        "---\n" +
        stringify(fields(map), { lineWidth: 0, compat: "yaml-1.1" }) +
        "---\n\n" +
        (changes.length || !target
          ? body.map((fn) => fn(map)).join("\n\n")
          : target.split("\n---\n").slice(1).join("\n---\n").trim()) +
        "\n";
      const check = article(output);
      if (next.body.length && !check.body.length)
        throw Error("Empty translated body");
      for (const key of [
        "author",
        "date",
        "lastUpdated",
        "image",
        "uploadedImage",
      ]) {
        if (
          JSON.stringify(next.fields[key]) !== JSON.stringify(check.fields[key])
        )
          throw Error("Stable field changed: " + key);
      }
      if (
        JSON.stringify(fencedCodeBlocks(output)) !==
        JSON.stringify(body.flatMap((fn) => fencedCodeBlocks(fn(map))))
      )
        throw Error("Fenced code changed");
      return output;
    },
  };
}
