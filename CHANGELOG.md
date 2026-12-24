# Changelog

## [0.3.0](https://github.com/dyeoh/flootlets/compare/v0.2.4...v0.3.0) (2026-12-20)


### ⚠ BREAKING CHANGES

* move to Solid 2 and Kobalte 2 ([#13](https://github.com/dyeoh/flootlets/issues/13))

### Features

* move to Solid 2 and Kobalte 2 ([#13](https://github.com/dyeoh/flootlets/issues/13)) ([5ef5b9f](https://github.com/dyeoh/flootlets/commit/5ef5b9fdef1e31329dae12ebcc91fa45dc9f876e))


### Documentation

* **registry:** group components by category ([#11](https://github.com/dyeoh/flootlets/issues/11)) ([92bf6ac](https://github.com/dyeoh/flootlets/commit/92bf6ac090710fd7998e6ea38ae8614793876651))

## [0.2.4](https://github.com/dyeoh/flootlets/compare/v0.2.3...v0.2.4) (2026-12-13)


### Features

* **activity-terrain:** add a heatmap that tilts into a 3D terrain ([#8](https://github.com/dyeoh/flootlets/issues/8)) ([c5351f5](https://github.com/dyeoh/flootlets/commit/c5351f5b3bcb08376b047da869745089be420e64))
* implemented marquee ([#7](https://github.com/dyeoh/flootlets/issues/7)) ([10ba15d](https://github.com/dyeoh/flootlets/commit/10ba15d1e7baa2f470b66ef5f0134f64534d1b95))


### Bug Fixes

* **registry:** install the versions each component was tested against ([#9](https://github.com/dyeoh/flootlets/issues/9)) ([c984388](https://github.com/dyeoh/flootlets/commit/c984388e282496a4eafaf158a4ff3cf6e5bc8f5f))

## [0.2.3](https://github.com/dyeoh/flootlets/compare/v0.2.2...v0.2.3) (2026-10-15)


### Bug Fixes

* **button:** don't create computations when clicked as a dialog trigger ([70a951b](https://github.com/dyeoh/flootlets/commit/70a951b8eeb70d09847f3ac8ccedbc485874a372))
* **quantity-stepper:** dim the number when disabled and size the field to the stepper ([d9ca469](https://github.com/dyeoh/flootlets/commit/d9ca46928df43b0aabc3ba1ca1016c88e6def3fe))

## [0.2.2](https://github.com/dyeoh/flootlets/compare/v0.2.1...v0.2.2) (2026-10-09)


### Bug Fixes

* **carousel:** count the gap between items as part of a page ([73b9fb2](https://github.com/dyeoh/flootlets/commit/73b9fb27cc3be594a924092e51384a0aff1000ed))
* **quantity-stepper:** call onChange only when the value changes ([e15e58e](https://github.com/dyeoh/flootlets/commit/e15e58ee00b43466b184e9fa8fbea325dec91cdd))

## [0.2.1](https://github.com/dyeoh/flootlets/compare/v0.2.0...v0.2.1) (2026-10-09)


### Documentation

* describe flootlets as a general solid component library ([87abfcc](https://github.com/dyeoh/flootlets/commit/87abfcce303d5db729d1e526c47c3c81aff59db3))

## [0.2.0](https://github.com/dyeoh/flootlets/compare/v0.1.0...v0.2.0) (2026-10-09)


### ⚠ BREAKING CHANGES

* flootlets now requires Tailwind CSS v4 in the app. Replace `import 'flootlets/styles.css'` with `@import 'flootlets/theme.css'` after `@import 'tailwindcss'`, plus `@source` pointing at node_modules/flootlets/dist. fl-* class names are replaced by data-slot attributes. Renamed props: Button variant primary -> default, danger -> destructive (now filled), new link; size md -> default, new icon. Badge, Alert and toast() `tone` -> `variant`: accent -> default, neutral -> secondary, info -> default, danger -> destructive. Spinner, Price and Dialog size md -> default; QuantityStepper size md -> default. `cx` is replaced by `cn`. Layout gaps use --gap / --min-item-width; Carousel uses --per-page / --gap.
* **theme:** the --fl-color-*, --fl-shadow-* and palette variables are gone as the way to theme; set the shadcn variables instead. --fl-color-bg -> --background, --fl-color-text -> --foreground, --fl-color-text-muted -> --muted-foreground, --fl-color-surface -> --muted, --fl-color-surface-raised -> --card, --fl-color-border -> --border, --fl-color-border-strong -> --input, --fl-color-accent and --fl-color-accent-text -> --primary, --fl-color-on-accent -> --primary-foreground, --fl-color-focus -> --ring, --fl-color-danger-text -> --destructive, --fl-color-success-text -> --success, --fl-color-warning-text -> --warning, --fl-color-neutral-text/-bg -> --secondary-foreground/--secondary. The -bg tints and accent-hover are now derived from those. --fl-radius-* -> --radius (Tailwind's rounded-* derive from it). The remaining --fl-* scales are internal and will be removed.

### Features

* add alert, toast, dialog and empty state ([dd19f85](https://github.com/dyeoh/flootlets/commit/dd19f859e88c12cc7ce8fb007c760165155d020f))
* add basic components (button, link, badge, spinner, skeleton, price, layout) ([f79fdd4](https://github.com/dyeoh/flootlets/commit/f79fdd4a6e855dd986ab6b90468a618afb50dfe4))
* add form components (field, text fields, select, checkbox, radio, quantity stepper) ([ddef3c3](https://github.com/dyeoh/flootlets/commit/ddef3c38bfaa5fa71a4e7a351c3d5f1728c91f5d))
* add shop components (product card, product image, stock badge, carousel, pagination) ([f501095](https://github.com/dyeoh/flootlets/commit/f5010957b84959a2071f9a7f870d0d814b11c7a0))
* **registry:** publish a shadcn registry ([bac4c37](https://github.com/dyeoh/flootlets/commit/bac4c3738fa286e06e94278f4564d75aa78a8f6f))
* restyle components with tailwind and shadcn variant names ([f9900c4](https://github.com/dyeoh/flootlets/commit/f9900c43d84786b31d630b38394e22cf49107a9c))
* **theme:** adopt shadcn theme variables with tailwind v4 ([c0bafe6](https://github.com/dyeoh/flootlets/commit/c0bafe6771a550f6f6940d51da3e4b6d5c684efb))
* **tokens:** add ink-and-red design tokens with light and dark themes ([425a9d3](https://github.com/dyeoh/flootlets/commit/425a9d327c501cd271423f5afc479eb8f7b2630d))


### Documentation

* add starlight documentation site and github pages deploy ([a85bcf9](https://github.com/dyeoh/flootlets/commit/a85bcf9f8f4a066ea8289f22b7406eca89227a12))
* add the tailwind + registry plan ([f0772a6](https://github.com/dyeoh/flootlets/commit/f0772a68d8f36479e40911081f5c16f024f46869))
