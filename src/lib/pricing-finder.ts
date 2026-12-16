// 料金ページの簡易診断で使う判定表。ロケールに依存しないため翻訳対象にしない。
// カテゴリ×規模ごとに src/data/pricing.json の key を関連度の高い順で1〜4件並べる。
export const pricingFinderCategoryIds = [
  "website",
  "site-improve",
  "automation",
  "ai",
  "advisor",
  "it-environment",
  "security",
] as const;

export const pricingFinderSizeIds = ["small", "standard", "large"] as const;

export type PricingFinderCategoryId = (typeof pricingFinderCategoryIds)[number];
export type PricingFinderSizeId = (typeof pricingFinderSizeIds)[number];

export const pricingFinderMatches: Record<
  PricingFinderCategoryId,
  Record<PricingFinderSizeId, readonly string[]>
> = {
  website: {
    small: ["lp-single-page", "website-launch", "design"],
    standard: ["website-launch", "website-renewal", "ecommerce-small"],
    large: ["website-custom", "website-renewal"],
  },
  "site-improve": {
    small: ["seo", "site-search", "form-prefill", "security-headers"],
    standard: ["cms", "content-platform", "performance", "accessibility"],
    large: ["inquiry-ai", "blog-comments", "multilingual-content"],
  },
  automation: {
    small: ["small-automation", "discovery"],
    standard: ["internal-tool", "mobile-app", "web-app"],
    large: ["web-app", "integrated-system"],
  },
  ai: {
    small: ["ai-training", "ai-improvement-starter"],
    standard: ["ai-chatbot-internal", "inquiry-ai"],
    large: ["ai-system-implementation"],
  },
  advisor: {
    small: [
      "it-advisor-light",
      "it-advisor-standard",
      "website-care",
      "deployment-spot",
    ],
    standard: ["it-advisor-plus", "website-updates"],
    large: ["it-advisor-prime", "website-growth", "maintenance"],
  },
  "it-environment": {
    small: ["device-kitting", "lan-small"],
    standard: ["lan-wired-wireless", "m365-google-migration", "device-kitting"],
    large: ["lan-wired-wireless", "m365-google-migration", "discovery"],
  },
  security: {
    small: ["security-headers", "security-pre-release-review"],
    standard: ["security-web-api-assessment", "security-pre-release-review"],
    large: [
      "security-remediation",
      "security-ongoing-support",
      "security-web-api-assessment",
    ],
  },
};
