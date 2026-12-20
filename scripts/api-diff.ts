// The semver gate: compares the public-surface report (api/flootlets.api.json,
// written by scripts/api-report.ts) at a pull request's base with the one on
// its head, sorts every difference into breaking or not, and fails when
// something breaks but the PR title doesn't say so.
//
// main is squash-merged, so the PR title becomes the commit release-please
// reads: `feat!: …` or `feat(button)!: …` is what makes the release a breaking
// one (a minor bump while flootlets is 0.x, a major after 1.0). Without the
// `!`, a breaking change would ship as a patch to everyone on `^0.x.y`.
//
// The rules are conservative: when a change can't be shown to be safe, it is
// breaking. AGENTS.md lists them, and tests/api-diff.test.ts pins each one.
//
//   PR_TITLE='feat: x' bun scripts/api-diff.ts --base <ref> [--head <ref>]
//
// --base and --head are git refs; the report is read at each. Without --head
// the report in the working tree is used, which is what CI does (the PR's
// merge commit is checked out, and `api:check` has just checked the report
// is current). The title comes only from the PR_TITLE environment variable,
// because it is untrusted text.
//
// The report's types live here rather than in api-report.ts, so this file and
// its tests never load the TypeScript compiler.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

/** Where the committed report lives. */
export const REPORT_FILE = 'api/flootlets.api.json';

/** A property of an exported type, or of an options object a function takes. */
export interface ApiMember {
  /** The property's type as TypeScript prints it, top-level union members sorted. */
  type: string;
  optional: boolean;
}

/** One parameter of a call signature. */
export interface ApiParam {
  name: string;
  optional: boolean;
  rest?: boolean;
  /** The parameter's type, when it is a named type or not an object. */
  type?: string;
  /** The parameter's properties, when its type is an unnamed object (a cva function's options). */
  members?: Record<string, ApiMember>;
}

/** One call signature of an exported function, or of a callable constant. */
export interface ApiSignature {
  typeParameters?: string;
  params: ApiParam[];
  returns: string;
}

/** One export of the package entry. */
export interface ApiExport {
  /** `function`, `const`, `interface`, `type`, `class` or `enum`; `+`-joined when a name is several. */
  kind: string;
  typeParameters?: string;
  /** For a type alias with no properties (`Space`), or a constant that is neither callable nor an object. */
  type?: string;
  signatures?: ApiSignature[];
  /**
   * Properties declared in flootlets (directly, or in a flootlets type it
   * extends). Properties inherited from outside the package, like every HTML
   * attribute, are not listed one by one; `bases` names where they come from.
   */
  members?: Record<string, ApiMember>;
  /** The types from outside flootlets that an interface or alias extends or intersects with. */
  bases?: string[];
}

/** A shadcn registry item, as `npx shadcn add` sees it. */
export interface ApiRegistryItem {
  type: string;
  /** Where each file is copied to in the app, relative to its registry root. */
  files: string[];
  /** npm packages installed with the item, as `name@range`. */
  dependencies: string[];
}

/** The whole public surface. Every list is sorted and every object's keys are, so the file diffs cleanly. */
export interface ApiReport {
  exports: Record<string, ApiExport>;
  registry: Record<string, ApiRegistryItem>;
  themeVariables: string[];
  dataSlots: string[];
}

/** One difference between two reports. */
export interface Change {
  breaking: boolean;
  /** What changed, as a path into the surface: `ButtonProps.loading`, `registry item button`. */
  where: string;
  what: string;
}

/**
 * Splits `a | (b | c) | d` on its top-level `|`. Brackets, braces, parentheses
 * and quotes nest; `=>` is skipped, so its `>` doesn't close a generic.
 *
 * @example
 * ```ts
 * splitUnion("'a' | (() => void) | undefined"); // ["'a'", '(() => void)', 'undefined']
 * ```
 */
export function splitUnion(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '=' && text[i + 1] === '>') i++;
    else if ('([{<'.includes(c)) depth++;
    else if (')]}>'.includes(c)) depth--;
    else if (c === '|' && depth === 0) {
      parts.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  parts.push(text.slice(from).trim());
  return parts.filter(Boolean);
}

/**
 * Whether a PR title marks a breaking change the Conventional Commits way:
 * `!` right before the colon.
 *
 * @example
 * ```ts
 * isMarkedBreaking('feat(button)!: drop the loading prop'); // true
 * isMarkedBreaking('feat(button): add a size'); // false
 * ```
 */
export const isMarkedBreaking = (title: string): boolean => /^\w+(\([^)]*\))?!:/.test(title.trim());

/**
 * Whether values of type `before` are all still accepted by `after`: every
 * member of the old union is in the new one. Only union members are compared
 * (`'sm' | 'lg'` → `'sm' | 'lg' | 'xl'`); anything subtler counts as a change.
 */
const widens = (before: string, after: string) => {
  const now = new Set(splitUnion(after));
  return splitUnion(before).every((t) => now.has(t));
};

/**
 * A type that only goes into flootlets: a component's props, a function's
 * parameters. Accepting more there (a new variant, a prop made optional)
 * breaks no caller. Anything else may be read by apps too, where the same
 * change would break an exhaustive `switch`, so it counts as breaking.
 */
type Direction = 'input' | 'other';

function compareType(where: string, before: string, after: string, direction: Direction): Change[] {
  if (before === after) return [];
  if (direction === 'input' && widens(before, after)) {
    return [{ breaking: false, where, what: `type widened from \`${before}\` to \`${after}\`` }];
  }
  return [{ breaking: true, where, what: `type changed from \`${before}\` to \`${after}\`` }];
}

function compareMembers(
  where: string,
  before: Record<string, ApiMember> = {},
  after: Record<string, ApiMember> = {},
  direction: Direction,
): Change[] {
  const changes: Change[] = [];
  for (const [name, old] of Object.entries(before)) {
    const at = `${where}.${name}`;
    const now = after[name];
    if (!now) {
      changes.push({ breaking: true, where: at, what: 'removed' });
      continue;
    }
    if (old.optional && !now.optional) {
      changes.push({ breaking: true, where: at, what: 'now required' });
    } else if (!old.optional && now.optional) {
      changes.push({
        breaking: direction !== 'input',
        where: at,
        what: 'now optional',
      });
    }
    // An optional member's type carries `| undefined`; making a member required
    // drops it, which is already reported above as the breaking part.
    const strip = (m: ApiMember) =>
      m.optional
        ? splitUnion(m.type)
            .filter((t) => t !== 'undefined')
            .join(' | ')
        : m.type;
    changes.push(...compareType(at, strip(old), strip(now), direction));
  }
  for (const [name, now] of Object.entries(after)) {
    if (name in before) continue;
    changes.push({
      breaking: !now.optional,
      where: `${where}.${name}`,
      what: now.optional ? 'added (optional)' : 'added, and required',
    });
  }
  return changes;
}

function compareParams(where: string, before: ApiParam[], after: ApiParam[]): Change[] {
  const changes: Change[] = [];
  for (let i = 0; i < Math.max(before.length, after.length); i++) {
    const old = before[i];
    const now = after[i];
    const at = `${where} parameter ${i + 1} (${(now ?? old)!.name})`;
    if (!now) {
      changes.push({ breaking: true, where: at, what: 'removed' });
      continue;
    }
    if (!old) {
      changes.push({
        breaking: !now.optional && !now.rest,
        where: at,
        what: now.optional || now.rest ? 'added (optional)' : 'added, and required',
      });
      continue;
    }
    if (old.name !== now.name) {
      // Callers pass arguments by position, so a new name breaks nobody.
      changes.push({ breaking: false, where: at, what: `renamed from \`${old.name}\`` });
    }
    if (old.optional && !now.optional) {
      changes.push({ breaking: true, where: at, what: 'now required' });
    } else if (!old.optional && now.optional) {
      changes.push({ breaking: false, where: at, what: 'now optional' });
    }
    if (!!old.rest !== !!now.rest) {
      changes.push({
        breaking: true,
        where: at,
        what: now.rest ? 'now a rest parameter' : 'no longer a rest parameter',
      });
    }
    if (old.members || now.members) {
      if (old.members && now.members) {
        changes.push(...compareMembers(at, old.members, now.members, 'input'));
      } else {
        changes.push({ breaking: true, where: at, what: 'type changed' });
      }
    } else {
      changes.push(...compareType(at, old.type ?? '', now.type ?? '', 'input'));
    }
  }
  return changes;
}

function compareSignatures(
  where: string,
  before: ApiSignature[] = [],
  after: ApiSignature[] = [],
): Change[] {
  if (before.length !== after.length) {
    // Overloads are matched by position, so adding or removing one can't be
    // told apart from changing another.
    return [
      {
        breaking: true,
        where,
        what: `call signatures changed from ${before.length} to ${after.length}`,
      },
    ];
  }
  return before.flatMap((old, i) => {
    const now = after[i]!;
    const at = before.length > 1 ? `${where} (signature ${i + 1})` : where;
    const changes: Change[] = [];
    if ((old.typeParameters ?? '') !== (now.typeParameters ?? '')) {
      changes.push({
        breaking: true,
        where: at,
        what: `type parameters changed from \`${old.typeParameters ?? 'none'}\` to \`${now.typeParameters ?? 'none'}\``,
      });
    }
    changes.push(...compareParams(at, old.params, now.params));
    // What a function returns is read by its callers: any change can break them.
    changes.push(...compareType(`${at} return type`, old.returns, now.returns, 'other'));
    return changes;
  });
}

function compareExport(name: string, before: ApiExport, after: ApiExport): Change[] {
  if (before.kind !== after.kind) {
    return [
      { breaking: true, where: name, what: `kind changed from ${before.kind} to ${after.kind}` },
    ];
  }
  const isType = /\b(interface|type)\b/.test(before.kind);
  const direction: Direction = isType && name.endsWith('Props') ? 'input' : 'other';
  const changes: Change[] = [];
  if ((before.typeParameters ?? '') !== (after.typeParameters ?? '')) {
    changes.push({
      breaking: true,
      where: name,
      what: `type parameters changed from \`${before.typeParameters ?? 'none'}\` to \`${after.typeParameters ?? 'none'}\``,
    });
  }
  if (before.type !== undefined || after.type !== undefined) {
    changes.push(...compareType(name, before.type ?? '(none)', after.type ?? '(none)', direction));
  }
  changes.push(...compareSignatures(name, before.signatures, after.signatures));
  // A function's own properties (Carousel.Item, toast.dismiss) are read by
  // apps, never passed in, so they are compared as `other`.
  changes.push(...compareMembers(name, before.members, after.members, direction));
  const bases = new Set(after.bases);
  for (const base of before.bases ?? []) {
    if (!bases.has(base)) {
      changes.push({
        breaking: true,
        where: name,
        what: `no longer extends \`${base}\` (its props are gone)`,
      });
    }
  }
  const old = new Set(before.bases);
  for (const base of after.bases ?? []) {
    if (!old.has(base)) {
      changes.push({
        breaking: direction !== 'input',
        where: name,
        what: `now extends \`${base}\``,
      });
    }
  }
  return changes;
}

/** `@kobalte/core@^2.1.1` → [`@kobalte/core`, `^2.1.1`]. */
function splitDependency(dependency: string): [name: string, range: string] {
  const at = dependency.lastIndexOf('@');
  return at > 0 ? [dependency.slice(0, at), dependency.slice(at + 1)] : [dependency, ''];
}

/**
 * The part of a version range that decides compatibility under semver: the
 * major version, or `0.minor` before 1.0. A range this can't read is its own
 * key, so any change to it counts.
 */
function compatibility(range: string): string {
  const version = /(\d+)\.(\d+)/.exec(range);
  if (!version) return range;
  return version[1] === '0' ? `0.${version[2]}` : version[1]!;
}

function compareRegistryItem(
  name: string,
  before: ApiRegistryItem,
  after: ApiRegistryItem,
): Change[] {
  const where = `registry item ${name}`;
  const changes: Change[] = [];
  if (before.type !== after.type) {
    changes.push({
      breaking: true,
      where,
      what: `type changed from ${before.type} to ${after.type}`,
    });
  }
  const files = new Set(after.files);
  for (const file of before.files) {
    if (!files.has(file)) {
      changes.push({
        breaking: true,
        where,
        what: `no longer writes \`${file}\` (apps that import it from there break)`,
      });
    }
  }
  for (const file of after.files) {
    if (!before.files.includes(file)) {
      changes.push({ breaking: false, where, what: `also writes \`${file}\`` });
    }
  }
  const oldDeps = new Map(before.dependencies.map(splitDependency));
  const newDeps = new Map(after.dependencies.map(splitDependency));
  for (const [dep, range] of oldDeps) {
    const now = newDeps.get(dep);
    if (now === undefined) {
      changes.push({ breaking: false, where, what: `no longer installs ${dep}` });
    } else if (now !== range) {
      const breaking = compatibility(range) !== compatibility(now);
      changes.push({
        breaking,
        where,
        what: `${dep} range changed from ${range} to ${now}${breaking ? ' (a new major, or a new minor before 1.0)' : ''}`,
      });
    }
  }
  for (const [dep, range] of newDeps) {
    if (!oldDeps.has(dep)) {
      changes.push({ breaking: false, where, what: `now installs ${dep}@${range}` });
    }
  }
  return changes;
}

/** Names in `before` and not in `after` (breaking), and the other way round (not). */
function compareNames(label: string, before: string[], after: string[]): Change[] {
  const now = new Set(after);
  const old = new Set(before);
  return [
    ...before
      .filter((n) => !now.has(n))
      .map((n): Change => ({ breaking: true, where: `${label} ${n}`, what: 'removed' })),
    ...after
      .filter((n) => !old.has(n))
      .map((n): Change => ({ breaking: false, where: `${label} ${n}`, what: 'added' })),
  ];
}

/**
 * Every difference between two reports, each marked breaking or not.
 *
 * @example
 * ```ts
 * const changes = compareReports(baseReport, headReport);
 * const broken = changes.filter((c) => c.breaking);
 * ```
 */
export function compareReports(before: ApiReport, after: ApiReport): Change[] {
  const changes: Change[] = [];
  for (const [name, old] of Object.entries(before.exports)) {
    const now = after.exports[name];
    changes.push(
      ...(now
        ? compareExport(name, old, now)
        : [{ breaking: true, where: name, what: 'export removed' }]),
    );
  }
  for (const name of Object.keys(after.exports)) {
    if (!(name in before.exports))
      changes.push({ breaking: false, where: name, what: 'export added' });
  }
  for (const [name, old] of Object.entries(before.registry)) {
    const now = after.registry[name];
    changes.push(
      ...(now
        ? compareRegistryItem(name, old, now)
        : [{ breaking: true, where: `registry item ${name}`, what: 'removed' }]),
    );
  }
  for (const name of Object.keys(after.registry)) {
    if (!(name in before.registry)) {
      changes.push({ breaking: false, where: `registry item ${name}`, what: 'added' });
    }
  }
  changes.push(...compareNames('theme variable', before.themeVariables, after.themeVariables));
  changes.push(...compareNames('data-slot', before.dataSlots, after.dataSlots));
  return changes;
}

/** The gate's decision and what to print. */
export interface Verdict {
  pass: boolean;
  message: string;
}

const line = (c: Change) => `  - ${c.where}: ${c.what}`;

/**
 * Decides whether a PR may merge with this title: it fails only when
 * something breaks and the title has no `!`.
 *
 * @example
 * ```ts
 * const { pass, message } = verdict(compareReports(base, head), process.env.PR_TITLE ?? '');
 * ```
 */
export function verdict(changes: Change[], title: string): Verdict {
  const breaking = changes.filter((c) => c.breaking);
  const other = changes.filter((c) => !c.breaking);
  const marked = isMarkedBreaking(title);
  const sections = [
    ...(breaking.length ? ['Breaking changes:', ...breaking.map(line)] : []),
    ...(other.length ? ['Non-breaking changes:', ...other.map(line)] : []),
  ];
  if (!changes.length) {
    return { pass: true, message: 'The public surface is unchanged.' };
  }
  if (!breaking.length) {
    return {
      pass: true,
      message: [...sections, '', 'Nothing in the public surface breaks.'].join('\n'),
    };
  }
  if (marked) {
    return {
      pass: true,
      message: [
        ...sections,
        '',
        `The title marks this as a breaking change ("${title.trim()}"), so release-please will release it as one.`,
      ].join('\n'),
    };
  }
  return {
    pass: false,
    message: [
      `The public surface changed in a breaking way, but the PR title doesn't say so ("${title.trim()}").`,
      '',
      ...sections,
      '',
      'Either undo the breaking changes above, or mark the PR as breaking: put `!` before the',
      'colon in its title (`feat!: …`, `feat(button)!: …`) and say in the description what',
      'apps must change. The title becomes the squash commit that release-please reads;',
      'without the `!` this ships as a non-breaking release, which `^` ranges install.',
    ].join('\n'),
  };
}

/** The report at a git ref, or undefined if that commit has none. */
function reportAt(ref: string, file: string): ApiReport | undefined {
  try {
    const text = execFileSync('git', ['show', `${ref}:${file}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return JSON.parse(text) as ApiReport;
  } catch {
    return undefined;
  }
}

if (import.meta.main) {
  const arg = (flag: string) => {
    const i = process.argv.indexOf(flag);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const base = arg('--base');
  const head = arg('--head');
  if (!base) {
    console.error('usage: PR_TITLE=<title> bun scripts/api-diff.ts --base <ref> [--head <ref>]');
    process.exit(2);
  }
  const before = reportAt(base, REPORT_FILE);
  if (!before) {
    // The PR that adds the report has nothing to compare against.
    console.log(`${base} has no ${REPORT_FILE}, so there is nothing to compare; skipping.`);
    process.exit(0);
  }
  const after = head
    ? reportAt(head, REPORT_FILE)
    : (JSON.parse(readFileSync(REPORT_FILE, 'utf8')) as ApiReport);
  if (!after) {
    console.error(`${head} has no ${REPORT_FILE}: run \`bun run api:update\` and commit it.`);
    process.exit(1);
  }
  const title = process.env.PR_TITLE ?? '';
  const result = verdict(compareReports(before, after), title);
  console.log(result.message);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Public surface\n\n\`\`\`text\n${result.message}\n\`\`\`\n`,
    );
  }
  process.exit(result.pass ? 0 : 1);
}
