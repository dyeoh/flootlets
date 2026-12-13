// Types for sidebar.mjs, so the tests (TypeScript) can import it.
export const CATEGORIES: { id: string; label: string }[];
export function componentSidebar(registry: {
  items: { type: string; categories?: string[]; meta?: { docs?: string } }[];
}): { label: string; items: { slug: string }[] }[];
