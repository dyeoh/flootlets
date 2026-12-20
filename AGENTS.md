# Working on flootlets

This guide is for anyone changing flootlets, human or AI agent: why it's built
this way, the conventions, and the checklist every component has to pass. For
_using_ flootlets, read [README.md](README.md).

Short version: **Tailwind and shadcn/ui conventions, theme variables for every
colour, server-render first, and accessibility isn't optional.**

## Where things are

Every file has one obvious place, so you can guess a path instead of
searching for it. `tests/structure.test.ts` enforces this layout and keeps
the map below current (it is printed by `scripts/print-tree.ts`, which holds
the notes):

<!-- tree:start (bun scripts/print-tree.ts --write) -->

```text
flootlets/
├── .github/             CI, the docs deploy and release-please
├── docs/                the Astro + Starlight docs site (GitHub Pages)
│   ├── plans/           design notes for work not done yet
│   └── src/             the site itself
│       ├── components/  Astro components the pages use (Example, Install)
│       ├── content/     the .mdx pages; content/docs/components/ has one per component
│       ├── examples/    live examples; each page renders them and shows their ?raw code
│       ├── lib/         helpers for the pages (theme tokens)
│       └── styles/      Tailwind entry and docs-only CSS
├── eslint/              the shared lint standard (base.js), its local rules and their tests
├── scripts/             build and maintenance scripts: bun scripts/<name>.ts
├── src/                 the package source; everything but src/test ships
│   ├── components/      one folder per component family
│   │   └── <Name>/      <Name>.tsx + <Name>.test.tsx; pure helpers beside them, each with a test
│   ├── lib/             pure helpers (<topic>.ts + <topic>.test.ts); never import components
│   ├── styles/          theme.css: theme variables, base rules, animations
│   ├── test/            shared test setup and helpers (not shipped)
│   └── index.ts         the package entry, and the only barrel
├── tests/               cross-cutting suites only: SSR, registry, exports, theme, structure
│   └── registry-smoke/  the app the registry smoke test installs every item into
├── AGENTS.md            conventions and decisions: read before changing anything
├── eslint.config.js     lint rules, run by bun run lint
└── registry.json        the shadcn registry items, built into docs/public/r/
```

<!-- tree:end -->

- **A component's folder holds everything about it:** `Button/Button.tsx`, its
  test `Button.test.tsx`, and any pure helper modules (kebab-case, each with
  its own test). Component files and folders are PascalCase; everything else
  is kebab-case. One component family per folder (`Layout` holds `Stack`,
  `Cluster` and `Grid`).
- **Field** is the one folder without a component: the props and classes the
  form components share. It belongs in `src/lib`, but its registry item is
  copied to `registry/flootlets/ui/field.ts`, and moving it would move that
  path for every app that installed it.
- **`tests/`** holds only suites that span the package (SSR, registry, exports,
  theme, classes, structure). They import the package through `../src`, as an
  app would; a single component's tests go beside it.
- **Shared test helpers** go in `src/test/` (`axe.ts`, `form.ts`,
  `fixtures.ts`), not in a test file.
- **No barrels** (`index.ts`) except `src/index.ts`, the package entry.

---

## 1. Design decisions

### SolidJS components, not web components

Browser support stopped being a deciding factor: Declarative Shadow DOM, CSS
`@layer` and JS modules each reach about 96–97% of users worldwide (StatCounter /
caniuse, September 2026). What decides is theming, accessibility and SEO, and
web components lose on all three: Shadow DOM blocks app CSS, ARIA references
can't cross shadow roots, and shadow content is a risk for crawlers. Solid
components render to plain HTML on the server and hydrate only where needed.

### How the package is built

Solid compiles JSX differently for the browser and for server rendering, so a
library that only ships browser-compiled JS breaks SSR. flootlets ships three
four things (see `package.json` exports):

| Output                  | Made by                    | Used by                                                                                    |
| ----------------------- | -------------------------- | ------------------------------------------------------------------------------------------ |
| `dist/source/`          | `tsc` with `jsx: preserve` | Solid apps and Astro (the `solid` export condition), which compile it for their own target |
| `dist/browser/index.js` | Vite library build         | apps without Solid tooling                                                                 |
| `dist/types/`           | `tsc`                      | everyone (TypeScript)                                                                      |
| `dist/theme.css`        | copied from `src/styles/`  | everyone: `@import 'flootlets/theme.css'` after Tailwind                                   |

Dependencies (`solid-js`, `@solidjs/web`, `@kobalte/core`,
`class-variance-authority`, `clsx`, `tailwind-merge`) are never bundled: apps
provide one copy each. flootlets needs Solid 2 (`solid-js` and `@solidjs/web`
are peer dependencies) and builds on Kobalte 2. Tailwind itself
runs in the app, which points `@source` at `node_modules/flootlets/dist` so the
components' classes are generated.
TypeScript is pinned to 5.9 because typescript-eslint (8.76) supports only
TypeScript below 6.1 and refuses to load with TypeScript 7. Everything else
(`tsc`, the build's `.d.ts` output, Vite, Vitest, Astro) already works on 7;
the smoke app's tsconfig would also have to drop `baseUrl`, which 7 removed.
Move when typescript-eslint supports 7 (typescript-eslint issue #10940).

### Styling: Tailwind v4 with shadcn/ui's conventions

Hand-written CSS per component was reinventing what shadcn/ui already does
well, so components follow it: anyone who knows shadcn can restyle flootlets.

- **Classes live in the component**, built with `cva` (variants) and `cn()`
  (clsx + tailwind-merge, in `src/lib/utils.ts`). The caller's `class` is
  merged last, so it overrides anything. There are no component stylesheets.
- **Variant and size names are shadcn's** (`default`, `destructive`, `outline`,
  `secondary`, `ghost`, `link`; `default`, `sm`, `lg`, `icon`), plus `success`
  and `warning` where a status is needed. Each cva config is exported
  (`buttonVariants`), as in shadcn.
- **Colours are only theme variables** (`bg-primary`, `text-muted-foreground`),
  never Tailwind palette colours (`bg-red-600`) or raw values, so themes work.
  `src/styles/theme.css` defines them and maps them into Tailwind with
  `@theme inline`; dark mode is `.dark`, `data-theme="dark"`, or the system.
- **State styles use Tailwind's variants** on Kobalte's and our data attributes
  (`data-highlighted:`, `data-expanded:`, `aria-invalid:`, `in-data-loading:`),
  and every part carries a `data-slot` (shadcn v4) for CSS targeting.
- **Focus is our global outline** (`:focus-visible` in theme.css, 2px solid
  `--ring`), not shadcn's translucent ring, which is below 3:1. Don't add
  `outline-none` to focusable elements.
- **Write class names whole.** Tailwind finds classes by scanning source text,
  so `bg-${variant}` never works; `tests/classes.test.ts` fails on any class
  that generates no CSS.

### shadcn registry, from the same source

Besides the npm package, flootlets is a shadcn registry: apps can copy a
component's code in with `npx shadcn add <url>` and own it.

- `registry.json` (repo root) lists the items: name, type, title, description,
  source files. `scripts/build-registry.ts` builds `docs/public/r/*.json`,
  served from Pages. It rewrites relative imports to the paths the shadcn CLI
  maps to the app's aliases (`@/lib/utils`, `@/registry/flootlets/ui/x`), works
  out npm and registry dependencies from the imports (npm ones as `name@range`,
  with the range from `package.json`, so a copied file never installs a newer
  major than it was tested against), adds a
  `// flootlets <version>, <docs>` header after the imports (the CLI drops
  comments before them), and turns `theme.css` into a `registry:theme` item.
- **Imports inside `src/` stay relative** (`../../lib/utils`, `../Button/Button`):
  the build relies on it. `tests/registry.test.ts` checks every source file is
  an item and every dependency resolves.
- `bun run registry:smoke` installs every item into a throwaway Astro + Solid +
  Tailwind app (`tests/registry-smoke/`) with the real, pinned shadcn CLI, then
  typechecks and builds it. CI runs it.

### Accessibility primitives

Interactive components with real keyboard and focus behaviour (select, dialog,
checkbox, radio, toast) are built on Kobalte, which is headless: it provides
behaviour and ARIA, and we provide every style, including the pointer cursor
on hover that browsers don't add to buttons by default (in theme.css).

---

## 2. Conventions

- **A new component** (its folder as in [Where things are](#where-things-are),
  the component and its `buttonVariants` in `Button.tsx`): export both from
  `src/index.ts`, and add it to `registry.json`. Give its registry item one
  category (`"categories": ["forms"]`): the ids and their order are in
  `docs/sidebar.mjs`, which builds the docs sidebar from them, and the README
  lists components under the same headings. A component with pure helper
  modules (`ActivityTerrain/terrain.ts`, `draw.ts`) lists them as further files
  of the same registry item, main file first; they are copied in beside it as
  `<item>-<file>.ts`. Helper modules export `const` functions: in a component
  folder, `export function` is reserved for components (`tests/exports.test.ts`).
- **Parts** carry `data-slot="<component>"` / `"<component>-<part>"`; variants and
  state are data attributes (`data-variant`, `data-size`, `data-loading`).
- **Theme variables** use shadcn/ui's names (`--primary`, `--muted-foreground`,
  `--radius`), in `src/styles/theme.css`. The values are shadcn's neutral theme,
  nudged where it misses WCAG AA; restyling for a real site happens there.
- **Icons** are the components in `src/lib/icons.tsx` (lucide's shapes), sized
  with `size-*` or the parent's `[&_svg]` rules.
- **Props:** forward unknown props to the root element, accept `class`, and
  never require a wrapper div for styling. `const rest = omit(props, 'class', …)`
  gives what to forward; the props the component handles are read from `props`
  itself (`props.class`), where they are used.
- **Imports:** reactivity and control flow (`createSignal`, `Show`, `For`,
  `omit`) come from `solid-js`; anything about the DOM (`JSX` types, `dynamic()`,
  `Portal`, `render`, `renderToString`) from `@solidjs/web`.
- **Money** is `{ amount, currency }` in minor units, the same shape the
  gnerkulfloot API returns. Format it with the shared helper, never by hand.
- **Never hoist JSX into a shared constant** (`const ICON = <svg>…</svg>`). Solid
  JSX creates real DOM nodes, so rendering one constant in two places _moves_
  the node and leaves the first place empty. Make it a component (`<CheckIcon />`).
- **Reactive props:** never pick between elements with an early `return` based on
  a prop (it runs once); use `<Show>`, `dynamic()` or JSX expressions.
- **Browser-only code** (Kobalte parts that can't server-render, `window`, layout
  reads, observers) runs in `onSettled` or behind a mounted signal, so the
  server render and the first browser render match. `onSettled` returns its
  own cleanup. See `Toaster` and `Marquee`.

### Solid 2

Solid 2 is not Solid 1: read `node_modules/solid-js/CHEATSHEET.md` before
writing reactive code. What matters most in this library:

- **Signal writes are batched.** After `setX(1)`, `x()` still returns the old
  value until the next microtask (or `flush()`). Code that measures and then
  calculates in one go keeps the measurement in a plain variable as well as a
  signal (see `Carousel`'s `measured`); an event handler that must read back
  what it just caused calls `flush()` first (see `ActivityTerrain`).
- **Effects have two parts:** `createEffect(() => what.it.reads(), (value) =>
sideEffect(value))`. Create them in the component body, never inside
  `onSettled` or a ref callback.
- **Ref callbacks only receive the element.** They run before it is in the
  page and can't register a cleanup: keep the element and do the work in
  `onSettled`.
- **Don't read props or signals at the top of a component body:** the value
  never updates, and dev builds warn (`STRICT_READ_UNTRACKED`). Read them in
  JSX, in a function, or in an event handler. A `default…` prop seeds local
  state with `createSignal(() => props.defaultFlat ?? false)`.
- **ARIA states are the strings `'true'` / `'false'`,** never booleans: a
  boolean renders as a bare attribute (`aria-busy=""`), which means false.
  The types reject it.
- **Context:** `<Ctx value={…}>` is the provider; `createContext<T | null>(null)`
  when a part should throw our own "render me inside <X>" message.
- **Lists by count** use `<Repeat count={n}>`; `<For>` is for real items.

### Motion

- **Animation is an enhancement.** The content is complete and usable if the
  animation never runs: no JavaScript, no canvas, or a hidden tab.
- **`prefers-reduced-motion` is honoured:** CSS animations use `motion-reduce:`,
  and scripted ones jump straight to their final state.
- **Per-frame state lives outside signals:** a plain object advanced in one
  `requestAnimationFrame` loop that stops when everything is at rest or off
  screen. Signals are for what the DOM shows. See `ActivityTerrain`.
- **Spring maths goes in `src/lib/motion.ts`:** pure functions (spring, decay,
  rubber band, easing) with no framework, DOM or clock, so they are unit-tested
  and survive a change of framework.

## 3. Accessibility checklist (every component)

- Works with keyboard only; focus is always visible (`:focus-visible` ring).
- Names: every control has an accessible name; icon-only buttons need `aria-label`.
- Errors and descriptions are linked with `aria-describedby`; invalid fields set `aria-invalid`.
- Buttons default to `type="button"` so they never submit forms by accident.
- Changes that happen without a page load (added to cart, errors) are announced
  through a live region.
- Colour contrast meets WCAG AA (4.5:1 for text, 3:1 for large text and UI) in
  light **and** dark; the contrast test enforces this for theme pairs.
- Motion respects `prefers-reduced-motion`.
- Tests: an axe check of the default render, plus keyboard interaction tests for
  anything interactive.

## 4. Tests

- `src/**/*.test.tsx` runs in jsdom (the `dom` project): rendering, interaction, axe.
- `tests/**/*.ssr.test.tsx` runs in Node with Solid's server build (the `ssr`
  project): every component must render to HTML on the server, as in Astro.
- The two projects have separate config files so their Solid compiler settings
  never mix.
- The DOM only changes when Solid flushes. The test setup flushes after every
  `fireEvent`, and `userEvent` awaits, so most tests need nothing. A test that
  writes a signal itself, or calls a callback directly (a stubbed
  `ResizeObserver`), calls `flush()` from `solid-js` before asserting.
- Kobalte 2 keeps its own live regions in `<body>` and returns focus a moment
  after a dialog closes: scope queries to the component and `waitFor` focus.
- `tests/theme.test.ts` checks contrast, theme blocks and the Tailwind mapping
  (`bun run check:theme <file>` runs the contrast check on any theme);
  `tests/classes.test.ts` compiles every class the components use and fails on
  any Tailwind doesn't know; `tests/exports.test.ts` checks every component is
  exported from the package entry (a missing export once slipped through
  unnoticed); `tests/structure.test.ts` checks the file layout and the map at
  the top of this file.
- Regression tests for browser-only bugs (like the Carousel's) simulate the
  geometry jsdom lacks. Check such a test fails with the fix removed.
- `bun run lint` fails on any warning: eslint-plugin-solid's warnings are real
  reactivity bugs.

## 5. Documentation site

`docs/` is an Astro + Starlight site, deployed to GitHub Pages
(https://dyeoh.github.io/flootlets/) by `.github/workflows/docs.yml` on every push to `main`.

- **Every component gets a page** in `docs/src/content/docs/components/`, in the same commit as
  the component: both install commands (`<Install items={[…]} />`), live examples, props,
  accessibility notes and its variants, `data-slot` parts and data attributes.
- **Examples are real Solid files** in `docs/src/examples/`. A page imports each one twice: once
  to render it, once with `?raw` to show its code. The code on the page is always the code that
  runs.
- **Only interactive examples get `client:*`.** Static ones are server-rendered with no
  JavaScript, as they would be in a storefront.
- **Dev vs build:** `astro dev` aliases `flootlets` to `src/` for live editing; `astro build`
  aliases it to `dist/` (the code the package ships), so every docs build is an end-to-end check
  that Astro can compile and server-render the published components.
- **Tailwind** comes in through Starlight's Tailwind integration (`docs/src/styles/tailwind.css`),
  plus Tailwind's preflight in the lowest layer, since the components expect it.
- Starlight's theme picker sets `data-theme` on `<html>`, which the theme already follows.

## 6. Doc style

- A short comment block at the top of each component file: what it is and when
  to use it.
- JSDoc on every exported component and prop: what it does and why, not how.
- Comments explain intent and invariants, not the code line by line.
- Changes to behaviour or props update the docs page in the same commit.

## 7. Commits

Conventional Commits, the format commitizen produces: run `bun run commit`, or
write it by hand. A `commit-msg` hook (commitlint) rejects anything else.

```
<type>(<scope>): <imperative lowercase summary>

<body: why>
```

- **Types:** `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.
- **Scopes:** `theme`, `registry`, `build`, `docs`, `ci`, or the component (`button`, `price`, `dialog`…).
- **Breaking changes** (renamed variables, props or classes) get `!` after the
  type/scope and a `BREAKING CHANGE:` footer.
- **Body lines never start with `word:`**: commitlint and release-please read
  that as the start of a footer, and the rest of the body is misread.

Before committing: `bun run lint && bun run typecheck && bun run test && bun run docs:build`.
CI runs the same, plus `check:exports`, the registry smoke test and commitlint on pull requests.

## 8. Releases

Versions come from the commits; nobody edits `version` by hand.
`.github/workflows/release.yml` runs release-please on every push to `main`. It
keeps a Release PR open with the next version, the `package.json` bump and the
`CHANGELOG.md` entry. Merging it tags `vX.Y.Z`, creates a GitHub Release and
publishes to npm through trusted publishing (GitHub OIDC, with provenance; the
trusted publisher on npmjs.com needs direct publish allowed, not just stage).
If publishing fails, fix it and run the Release workflow by hand (Run
workflow) to publish the version on `main`.

Before 1.0 (`release-please-config.json`): a breaking change bumps the minor
version (0.2.0 → 0.3.0), and `feat` and `fix` bump the patch. `docs` changes are
listed in the changelog; `refactor`, `test`, `build`, `ci` and `chore` are
not. The version also goes into the docs footer and every registry file's
header.
