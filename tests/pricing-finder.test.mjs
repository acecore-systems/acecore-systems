import assert from "node:assert/strict";
import { test } from "node:test";

import pricing from "../src/data/pricing.json" with { type: "json" };
import {
  pricingFinderCategoryIds,
  pricingFinderMatches,
  pricingFinderSizeIds,
} from "../src/lib/pricing-finder.ts";
import { validatePricingFinder } from "../src/lib/systems-content-validation.ts";

const pricingKeys = new Set(pricing.items.map((item) => item.key));

const validateMatches = (matches) => {
  const errors = [];
  validatePricingFinder(pricingKeys, errors, {
    categoryIds: pricingFinderCategoryIds,
    sizeIds: pricingFinderSizeIds,
    matches,
  });
  return errors;
};

test("現在の判定表は料金keyと規模の組み合わせを満たす", () => {
  const errors = [];
  validatePricingFinder(pricingKeys, errors);

  assert.deepEqual(errors, []);
});

test("判定表に存在しない料金keyを検出する", () => {
  const matches = structuredClone(pricingFinderMatches);
  matches.website.small = ["unknown-key", "design"];

  assert.deepEqual(validateMatches(matches), [
    "src/lib/pricing-finder.ts.matches.website.small[0]: 未知の料金keyです。",
  ]);
});

test("空のセル、5件のセル、同一セル内の重複を検出する", () => {
  const emptyCell = structuredClone(pricingFinderMatches);
  emptyCell.website.small = [];
  assert.deepEqual(validateMatches(emptyCell), [
    "src/lib/pricing-finder.ts.matches.website.small: 1〜4件必要です。",
  ]);

  const fiveItemCell = structuredClone(pricingFinderMatches);
  fiveItemCell.website.small = [
    "design",
    "lp-single-page",
    "website-launch",
    "website-renewal",
    "ecommerce-small",
  ];
  assert.deepEqual(validateMatches(fiveItemCell), [
    "src/lib/pricing-finder.ts.matches.website.small: 1〜4件必要です。",
  ]);

  const duplicateCell = structuredClone(pricingFinderMatches);
  duplicateCell.website.small = ["design", "design"];
  assert.deepEqual(validateMatches(duplicateCell), [
    "src/lib/pricing-finder.ts.matches.website.small[1]: 重複しています。",
  ]);
});

test("小規模な業務自動化と既存アプリの公開支援を区別する", () => {
  assert.deepEqual(pricingFinderMatches.automation.small, [
    "small-automation",
    "discovery",
  ]);
  assert.ok(pricingFinderMatches.advisor.small.includes("deployment-spot"));
});

test("大規模なサイト制作では個別制作を優先する", () => {
  assert.equal(pricingFinderMatches.website.large[0], "website-custom");
  assert.ok(!pricingFinderMatches.website.large.includes("ecommerce-small"));
});

test("pricing.jsonの全料金keyが判定表のいずれかのセルに現れる", () => {
  const assignedKeys = new Set(
    Object.values(pricingFinderMatches).flatMap((sizes) =>
      Object.values(sizes).flat(),
    ),
  );

  for (const key of pricingKeys) {
    assert.equal(
      assignedKeys.has(key),
      true,
      `${key} is not assigned to any finder cell`,
    );
  }
});
