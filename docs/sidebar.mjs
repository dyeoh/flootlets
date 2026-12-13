// @ts-check
// The docs sidebar's component groups, worked out from registry.json so there
// is one place a component's category is written down: its registry item's
// `categories`. A page shared by several items (Spinner and Skeleton on
// /components/loading/) is listed once, in the order the registry has it.
//
// To add a category: add it here, then use its id in registry.json.
// tests/registry.test.ts checks every component has one and every docs page
// under components/ ends up in a group.

/** Every category, in the order the sidebar and README show them. */
export const CATEGORIES = [
  { id: 'basics', label: 'Basics' },
  { id: 'forms', label: 'Forms' },
  { id: 'feedback', label: 'Feedback and overlays' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'shop', label: 'Shop' },
  { id: 'data', label: 'Data display' },
  { id: 'motion', label: 'Motion' },
];

/**
 * The docs page of a registry item as a Starlight slug:
 * https://…/flootlets/components/alert/ → components/alert.
 * @param {{ meta?: { docs?: string } }} item
 * @returns {string | undefined}
 */
const docsSlug = (item) => item.meta?.docs?.match(/(components\/[a-z-]+)\/?$/)?.[1];

/**
 * One Starlight sidebar group per category that has pages.
 * @param {{ items: { type: string, categories?: string[], meta?: { docs?: string } }[] }} registry
 * @returns {{ label: string, items: { slug: string }[] }[]}
 */
export function componentSidebar(registry) {
  return CATEGORIES.map(({ id, label }) => {
    const slugs = registry.items
      .filter((item) => item.type === 'registry:ui' && item.categories?.includes(id))
      .map(docsSlug)
      .filter((slug) => slug !== undefined);
    return { label, items: [...new Set(slugs)].map((slug) => ({ slug })) };
  }).filter((group) => group.items.length > 0);
}
