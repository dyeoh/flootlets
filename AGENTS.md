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
├── api/                 the public-surface report the semver gate compares (bun run api:update)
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
- **Colours are only theme variables** (`bg-primary`), so themes work; lint
  rejects palette colours and raw values. `src/styles/theme.css` defines them
  and maps them into Tailwind with `@theme inline`; dark mode is `.dark`,
  `data-theme="dark"`, or the system.
- **State styles use Tailwind's variants** on Kobalte's and our data attributes
  (`data-highlighted:`, `data-expanded:`, `aria-invalid:`, `in-data-loading:`),
  and every part carries a `data-slot` (shadcn v4) for CSS targeting.
- **Focus is our global outline** (`:focus-visible` in theme.css, 2px solid
  `--ring`), not shadcn's translucent ring, which is below 3:1. Don't add
  `outline-none` to focusable elements.
- **Write class names whole.** Tailwind finds classes by scanning source text,
  so `bg-${variant}` never works.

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

### Code rules and what enforces them

`bun run lint` runs the shared standard in `eslint/base.js` (with this repo's
paths in `eslint.config.js`) and fails on any warning. It first runs
`bun run docs:types` (`astro sync`), because the docs site's `astro:content`
types are generated into the git-ignored `docs/.astro/`: without them the
type-aware rules see unresolved types, so lint would pass on a machine that
happened to have built the docs and fail on a fresh clone or in CI. Each rule below is
checked by a tool, so the prose after the table only covers what no tool can.
`eslint/base.js` says why each rule is on, and why the ones left off are off.

| Rule                                                                                     | Enforced by                                                                     | Configured in                                      |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------- |
| No `any`, no `@ts-ignore`, no unawaited promises, exhaustive `switch`, type-only imports | typescript-eslint strict + stylistic, type-aware                                | `eslint/base.js` (`flootlets/typescript`)          |
| Solid 2 APIs only (`@solidjs/web`, not `solid-js/web`), reactivity used correctly        | eslint-plugin-solid's Solid 2 rule set (`solid/removed-api`, `solid/imports`…)  | `eslint/base.js` (`flootlets/solid`)               |
| ARIA states are the strings `'true'` / `'false'`                                         | `@solidjs/web`'s JSX types, and `solid/no-boolean-enumerated-attribute`         | `tsconfig.json`, `eslint/base.js`                  |
| Labels, roles, alt text, keyboard support in JSX                                         | eslint-plugin-jsx-a11y-x (strict, plus four more rules)                         | `eslint/base.js` (`flootlets/a11y`)                |
| A component's root element has a `data-slot`                                             | local rule `flootlets/require-data-slot`                                        | `eslint/rules/require-data-slot.js`                |
| No `window`, `document`, `matchMedia`… while rendering (server-render first)             | local rule `flootlets/no-render-time-browser-globals`                           | `eslint/rules/no-render-time-browser-globals.js`   |
| No default exports in components                                                         | `import-x/no-default-export`                                                    | `eslint/base.js` (`flootlets/layering/components`) |
| `src/lib` never imports components; shipped code never imports docs, tests or helpers    | `no-restricted-imports`                                                         | `eslint/base.js` (`flootlets/layering/*`)          |
| One import order, each module imported once, no import cycles                            | eslint-plugin-simple-import-sort, `import-x/no-duplicates`, `import-x/no-cycle` | `eslint/base.js` (`flootlets/imports`)             |
| Shipped code imports only `dependencies` and `peerDependencies`                          | `import-x/no-extraneous-dependencies`                                           | `eslint/base.js` (`flootlets/imports`)             |
| Colours are theme variables, never palette or raw colours                                | better-tailwindcss `no-restricted-classes`                                      | `eslint/base.js` (`RAW_COLOURS`)                   |
| Classes exist in Tailwind and the theme, don't conflict, are in Tailwind's order         | better-tailwindcss; `tests/classes.test.ts` for strings it can't see            | `eslint/base.js` (`flootlets/tailwind`)            |
| PascalCase component files and folders, kebab-case everything else                       | eslint-plugin-check-file                                                        | `eslint/base.js` (`flootlets/naming`)              |
| Where each file goes, no barrels, the layout map is current                              | `tests/structure.test.ts`                                                       | `scripts/print-tree.ts` (the map's notes)          |
| Every export and every prop of a `*Props` interface has a TSDoc comment                  | eslint-plugin-jsdoc `require-jsdoc`, eslint-plugin-tsdoc `syntax`               | `eslint/base.js` (`flootlets/docs`)                |
| No `test.only` / `.skip`, no `console.log` in `src`                                      | `no-restricted-properties`, `no-console`                                        | `eslint/base.js` (`flootlets/tests`, `/console`)   |
| Every `eslint-disable` says why                                                          | `@eslint-community/eslint-comments/require-description`                         | `eslint/base.js` (`flootlets/eslint-comments`)     |
| Formatting                                                                               | Prettier (`prettier --check` in `bun run lint`)                                 | `.prettierrc.json`                                 |
| `api/flootlets.api.json` matches the public surface the code has                         | `bun run api:check` (CI)                                                        | `scripts/api-report.ts`                            |
| A PR that breaks the public surface has `!` in its title                                 | `bun run api:diff` (CI, pull requests only)                                     | `scripts/api-diff.ts`                              |

An `eslint-disable` comment is for a place where the rule is wrong, and its
description says why (`-- KDialog.Root renders no element`). Don't switch a
rule off for a whole file or folder to get past it.

### Conventions no tool checks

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
- **Parts** carry `data-slot="<component>"` / `"<component>-<part>"` (lint
  checks each component's root; name the inner parts too); variants and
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
- **Money** is `{ amount, currency }` in minor units, the same shape the
  gnerkulfloot API returns. Format it with the shared helper, never by hand.
- **Never hoist JSX into a shared constant** (`const ICON = <svg>…</svg>`). Solid
  JSX creates real DOM nodes, so rendering one constant in two places _moves_
  the node and leaves the first place empty. Make it a component (`<CheckIcon />`).
- **Reactive props:** never pick between elements with an early `return` based on
  a prop (it runs once); use `<Show>`, `dynamic()` or JSX expressions.
- **Browser-only code** (Kobalte parts that can't server-render, layout reads,
  observers) runs in `onSettled` or behind a mounted signal, so the server
  render and the first browser render match; lint catches browser globals
  read while rendering, not helpers that read them for you. `onSettled`
  returns its own cleanup. See `Toaster` and `Marquee`.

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
- `eslint/rules/*.test.ts` run each local lint rule through ESLint's
  RuleTester, in the `eslint` project (plain Node).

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

## 6. Comments and docs

- **Comments say why**, not what: the decision, the browser bug, the
  invariant a reader would otherwise break. A comment that restates the next
  line goes.
- **TSDoc on every export and prop** says how to use it: what it is for, what
  the caller must know, `@defaultValue` for an optional prop with a default,
  `@example` for every component and wherever usage isn't obvious, and
  `@param` / `@returns` only when they add something the types don't say.
  Lint requires the comment and checks its syntax; whether it helps is review's job.
- **A short block comment at the top of each component file**: what it is,
  when to use it, and the decisions behind it.
- Changes to behaviour or props update the docs page in the same commit.

````tsx
/** Props for {@link QuantityStepper}: the shared field props, plus the number's. */
export interface QuantityStepperProps extends FieldProps {
  /**
   * Lowest allowed quantity. Removing an item is a separate action, so it
   * doesn't go to 0 unless you say so.
   * @defaultValue `1`
   */
  min?: number;
}

/**
 * A number with − and + buttons, for quantities. It behaves as a native
 * spinbutton, stays within `min` and `max`, and announces changes.
 *
 * @example
 * ```tsx
 * <QuantityStepper label="Quantity" value={line.qty} max={line.stock} onChange={setQty} />
 * ```
 */
export function QuantityStepper(props: QuantityStepperProps) {
````

Lint rules (`eslint/rules/*.js`) and scripts document themselves the same
way, in JSDoc: what the rule reports, why, and an example of each side.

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
  type/scope and a `BREAKING CHANGE:` footer. On a pull request, the `!` goes
  in its title, which becomes the squash commit: see
  [the public surface](#8-the-public-surface-and-the-semver-gate).
- **Body lines never start with `word:`**: commitlint and release-please read
  that as the start of a footer, and the rest of the body is misread.

Before committing: `bun run lint && bun run typecheck && bun run api:check && bun run test && bun run docs:build`.
CI runs the same, plus `check:exports`, the registry smoke test, and on pull
requests commitlint and the semver gate.

History on `main` is linear: pull requests are squash-merged, so the **PR
title** becomes the commit on `main` that release-please reads, and must be a
Conventional Commit too. Rebase, never merge. `bun install` (or `bun run
setup`) installs the git hooks and makes `git pull` and `git merge`
fast-forward only in this clone.

### Rules and what enforces them

| Rule                                                        | Enforced by                                               | Configured in                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Commit messages are Conventional Commits                    | commitlint: `commit-msg` hook, and CI on the PR's commits | `commitlint.config.js`, `simple-git-hooks` in `package.json`, `.github/workflows/ci.yml`       |
| PR titles are Conventional Commits                          | commitlint on the title, in CI's `check` job              | `.github/workflows/ci.yml` ("Lint pull request title")                                         |
| Linear history, no merge commits                            | GitHub ruleset on `main` (squash only, PR required)       | GitHub repository settings                                                                     |
|                                                             | `pre-push` hook refuses merge commits and pushes to main  | `scripts/pre-push.sh`, `simple-git-hooks` in `package.json`                                    |
|                                                             | `pull.ff only` and `merge.ff only` in the clone           | `scripts/setup.sh` (run by `prepare` / `bun run setup`)                                        |
| Versions and changelog come from commits, never hand-edited | release-please Release PR                                 | `.github/workflows/release.yml`, `release-please-config.json`, `.release-please-manifest.json` |
| Lint, formatting, types, tests, build, exports, docs build  | CI `check` job (required check)                           | `.github/workflows/ci.yml`, `eslint.config.js`, `.prettierrc.json`, `vitest*.config.ts`        |
| Registry items install and build in a real app              | CI `registry-smoke` job (required check)                  | `.github/workflows/ci.yml`, `scripts/registry-smoke.ts`                                        |

## 8. The public surface and the semver gate

Apps depend on more than the exported names, and a release that breaks any
of it has to be a breaking release. The public surface is:

- **The npm package's exports and their types:** every name `src/index.ts`
  exports, each function's parameters and return type, each props
  interface's props (the ones flootlets declares, plus the outside types it
  extends, like `JSX.HTMLAttributes<HTMLDivElement>`) and each cva config's
  variant names and values.
- **The shadcn registry:** each item's name, the paths its files are copied to
  (`registry/flootlets/ui/button.tsx`), and the npm packages it installs.
- **Theme variables:** every custom property `src/styles/theme.css` declares
  (`--primary`, `--color-primary`, `--animate-fade-in`), by name; values are
  for themes to change.
- **`data-slot` names**, which are documented as a styling hook. Every one is a
  string literal in the source; the report script refuses a computed one,
  since it couldn't see it.

`bun run api:update` writes all of it to `api/flootlets.api.json`
(`scripts/api-report.ts`, using the TypeScript compiler with the build's
options). The file is committed, so every change to the surface shows up in
the PR's diff. CI runs `bun run api:check`, which fails when the file is out
of date: after changing anything above, run `bun run api:update` and commit
the result with the change.

On a pull request, CI then runs the gate (`scripts/api-diff.ts`): it compares
the report at the PR's base with the PR's, and fails when something is
breaking and the title has no `!` before the colon (`feat!: …`,
`feat(button)!: …`). The failure lists each breaking change. To pass, undo the
change, or mark the PR as breaking: edit the title (CI reruns on the edit) and
say in the description what apps must change. To try it locally:
`PR_TITLE='feat: …' bun run api:diff --base main` (add `--head <ref>` to
compare two commits instead of the working tree).

When in doubt the gate calls a change breaking. Its rules
(`tests/api-diff.test.ts` pins each one):

| Change                                                                                                   | Breaking?                                           |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| An export, optional prop, variant value, registry item, file target, theme variable or `data-slot` added | no                                                  |
| Any of those removed or renamed (a rename is a removal plus an addition)                                 | yes                                                 |
| An export's kind (`function`, `interface`…) or type parameters changed                                   | yes                                                 |
| A required prop, member or parameter added                                                               | yes                                                 |
| An optional prop, member or parameter added                                                              | no                                                  |
| Optional made required                                                                                   | yes                                                 |
| Required made optional                                                                                   | no for `*Props` and parameters; yes for other types |
| A type widened (new union members only: a new variant value)                                             | no for `*Props` and parameters; yes for other types |
| Any other type change (narrowed, changed, a return type)                                                 | yes                                                 |
| A props interface stops extending an outside type                                                        | yes                                                 |
| A props interface starts extending one                                                                   | no (yes for other types)                            |
| An overload added or removed                                                                             | yes                                                 |
| A parameter renamed                                                                                      | no (callers pass arguments by position)             |
| A registry item's type changed                                                                           | yes                                                 |
| A registry item's npm dependency added or dropped                                                        | no                                                  |
| A dependency's range moved to a new major (or a new minor before 1.0)                                    | yes; within one, no                                 |

"For other types" means types an app may read as well as pass in (`Money`,
`ToastOptions`, a compound component's parts): widening one breaks an
exhaustive `switch`. Types are compared as TypeScript prints them, so a change
inside a named type (`Space`) shows up where that type is exported, not in
every prop that uses it. A rename the gate can't see as one, or a change that
breaks behaviour without touching the surface, still needs the `!` by hand.

## 9. Releases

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
