// Additions in a release stay hidden together until their translations are complete.
// Explicit paths prevent an unrelated existing translation from being bypassed.
export const contentReleases = Object.freeze({
  website: {
    route: "/services/website/",
    paths: [
      "/serviceDetails/website",
      "/services/entryPoints/2",
      "/services/services/8",
      "/home/consultationSituations/6",
      "/contact/faqs/3",
      "/pricing/items/35",
      "/pricing/items/36",
      "/pricing/items/37",
      "/pricing/items/38",
      "/pricing/items/39",
      "/pricing/items/40",
      "/pricing/items/41",
      "/pricing/items/42",
    ],
  },
  // Releases without a route only hide their own nodes, never a whole page.
  mobileApp: {
    paths: ["/serviceDetails/development/offerings/6", "/pricing/items/43"],
  },
});

export function getContentNode(tree, pointer) {
  return pointer
    .slice(1)
    .split("/")
    .reduce(
      (node, key) =>
        node && typeof node === "object" && Object.hasOwn(node, key)
          ? node[key]
          : undefined,
      tree,
    );
}

export function getAvailableContentRouteLocales(
  route,
  locales,
  pendingContent = {},
) {
  const release = Object.values(contentReleases).find(
    (item) => item.route === route,
  );
  return release
    ? locales.filter(
        (locale) =>
          !release.paths.some((pointer) =>
            pendingContent[pointer]?.locales.includes(locale),
          ),
      )
    : [...locales];
}

export function isContentUnavailable(pointer, locale, pendingContent = {}) {
  if (pendingContent[pointer]?.locales.includes(locale)) return true;
  return Object.values(contentReleases).some(
    (release) =>
      release.paths.includes(pointer) &&
      release.paths.some((path) =>
        pendingContent[path]?.locales.includes(locale),
      ),
  );
}
