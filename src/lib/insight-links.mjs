import translationState from "../i18n/translation-state.json" with { type: "json" };
import { getAvailableContentRouteLocales } from "./pending-content.mjs";

export const insightSlugs = Object.freeze([
  "ios-business-card-ocr",
  "station-stop-resolution",
  "queues-cron-image-jobs",
  "discord-polling-recovery",
  "delta-sync-business-keys",
  "vectorize-published-revisions",
  "ardour-sfizz-cc11",
  "dynmap-tile-regression",
  "gift-checkout-two-devices",
  "css-catalog-regression",
  "durable-objects-sql-index",
  "http-429-checkpoint",
  "acecore-systems-site-renewal",
  "ai-chat-markdown-link-safety",
  "ai-monkey-testing-methodology",
  "ai-reply-capability-guardrails",
  "alpha-lore-evidence-review",
  "astro-accessibility-guide",
  "astro-ai-contact-chat",
  "astro-cloudflare-site-architecture",
  "astro-i18n-blog-translation",
  "astro-performance-tuning",
  "astro-seo-and-structured-data",
  "astro-ux-and-code-quality",
  "cloudflare-only-blog-comments",
  "cloudflare-pages-security",
  "cloudflare-payment-event-boundaries",
  "cloudflare-ssl-advanced-certificate-manager",
  "cloudflare-vectorize-implementation-guide",
  "cloudflare-vectorize-safe-implementation",
  "cms-selection-and-turnstile",
  "codex-task-routing-design",
  "copilot-translation-pipeline",
  "desktop-automation-shared-lock",
  "dynmap-512-migration",
  "gradle-cache-ci-measurement",
  "hatt-homepage-launch",
  "homepage-production-cost-guide",
  "minecraft-latency-investigation",
  "multi-service-session-lifecycle",
  "nextcloud-talk-operations-notifications",
  "openclaw-monitoring-investigation",
  "openai-decisions-api-adoption",
  "private-dashboard-access-and-aggregation",
  "profile-import-draft-boundaries",
  "public-image-cache-and-api-rate-limits",
  "restic-r2-backup-verification",
  "search-console-editorial-evaluation",
  "service-cta-contact-prefill",
  "tax-return-with-copilot",
  "ubuntu26-lts-upgrade-recovery",
  "user-css-versioned-theme-safety",
  "vitepress-to-starlight-migration",
  "website-improvement-batches",
  "website-improvement-final-batch",
  "git-dvc-creative-restore",
  "public-register-snapshot-review",
  "commerce-state-readback",
  "discord-audio-processing-boundaries",
  "zoho-to-kagoya-mail-migration",
]);

const insightSlugSet = new Set(insightSlugs);
const supportedLocales = Object.freeze([
  "ja",
  "en",
  "zh-cn",
  "es",
  "pt",
  "fr",
  "ko",
  "de",
  "ru",
]);
const nonDefaultLocaleSet = new Set(supportedLocales.slice(1));
const localizedContentId = /^(en|zh-cn|es|pt|fr|ko|de|ru)\/([^/]+?)(?:\.md)?$/;
const insightUrl =
  /^(?:(https:\/\/(?:www\.)?(?:acecore\.net|systems\.acecore\.net))?)\/(?:(ja|en|zh-cn|es|pt|fr|ko|de|ru)\/)?(?:blog|insights)\/([^/?#]+)\/?([?#].*)?$/;
const systemsOrigin = "https://systems.acecore.net";
const systemsPagePath =
  /^\/(?:services(?:\/(?:development|it-advisor|operations|security|site-functions|site-quality|website))?|pricing|guide|works(?:\/acecore-site-platform)?|contact(?:\/thanks)?|privacy)\/?$/u;

export function getInsightSlug(id) {
  const normalized = id.replace(/\.md$/i, "");
  return normalized.match(localizedContentId)?.[2] ?? normalized;
}

export function getInsightLocale(id) {
  return id.replace(/\.md$/i, "").match(localizedContentId)?.[1] ?? "ja";
}

export function isInsightForLocale(entry, locale) {
  return getInsightLocale(entry.id) === locale;
}

export function getAvailableInsightLocales(
  slug,
  pendingInsights = translationState.pendingInsights ?? {},
) {
  const pendingLocales = pendingInsights[slug]?.locales ?? [];
  return supportedLocales.filter((locale) => !pendingLocales.includes(locale));
}

export function getAvailableRouteLocales(path, pendingInsights) {
  const pathname = new URL(path, systemsOrigin).pathname;
  const segments = pathname.split("/").filter(Boolean);
  if (supportedLocales.includes(segments[0])) segments.shift();
  if (segments.length === 2 && segments[0] === "insights") {
    return getAvailableInsightLocales(segments[1], pendingInsights);
  }
  return getAvailableContentRouteLocales(
    `/${segments.join("/")}/`,
    supportedLocales,
    translationState.pendingContent,
  );
}

export function getLocalizedInsightHref(
  slug,
  locale,
  suffix = "",
  pendingInsights,
) {
  const availableLocale = getAvailableInsightLocales(
    slug,
    pendingInsights,
  ).includes(locale)
    ? locale
    : "ja";
  const prefix = availableLocale === "ja" ? "" : `/${availableLocale}`;
  return `${prefix}/insights/${slug}/${suffix}`;
}

export function resolveInsightHref(href, locale = "ja") {
  const match = href.match(insightUrl);
  if (match) {
    const [, origin = "", sourceLocale = "", slug, suffix = ""] = match;
    if (insightSlugSet.has(slug)) {
      return getLocalizedInsightHref(slug, locale, suffix);
    }

    if (origin.includes("systems.acecore.net")) return href;

    const legacyPrefix =
      sourceLocale &&
      sourceLocale !== "ja" &&
      nonDefaultLocaleSet.has(sourceLocale)
        ? `/${sourceLocale}`
        : "";
    return `https://acecore.net${legacyPrefix}/blog/${slug}/${suffix}`;
  }

  const isAbsoluteSystemsUrl = href.startsWith(`${systemsOrigin}/`);
  if (!isAbsoluteSystemsUrl && !href.startsWith("/")) return href;

  const url = new URL(href, systemsOrigin);
  if (url.origin !== systemsOrigin) return href;

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments[0] && nonDefaultLocaleSet.has(segments[0])) {
    segments.shift();
  } else if (segments[0] === "ja") {
    segments.shift();
  }

  const unprefixedPath = `/${segments.join("/")}${
    url.pathname.endsWith("/") && segments.length > 0 ? "/" : ""
  }`;
  if (unprefixedPath !== "/" && !systemsPagePath.test(unprefixedPath)) {
    return href;
  }

  if (unprefixedPath === "/services/" && url.hash === "#web") {
    url.hash = "#web-app";
  }

  const prefix = locale === "ja" ? "" : `/${locale}`;
  const localizedPath =
    unprefixedPath === "/" ? `${prefix}/` || "/" : `${prefix}${unprefixedPath}`;
  return `${localizedPath}${url.search}${url.hash}`;
}

function getLocaleFromFileUrl(fileURL) {
  if (!fileURL) return "ja";
  const path = decodeURIComponent(fileURL.pathname).replaceAll("\\", "/");
  const match = path.match(
    /\/src\/content\/insights\/(en|zh-cn|es|pt|fr|ko|de|ru)\//,
  );
  return match?.[1] ?? "ja";
}

export const insightLinksPlugin = Object.freeze({
  name: "resolve-insight-links",
  link(node, context) {
    if (typeof node.url !== "string") return;

    const resolvedUrl = resolveInsightHref(
      node.url,
      getLocaleFromFileUrl(context.fileURL),
    );
    if (resolvedUrl === node.url) return;

    context.replaceNode(node, { ...node, url: resolvedUrl });
  },
});
