// Prints the annotated repository layout that AGENTS.md shows near its top.
// The notes live here, next to the code that checks them against the real
// tree, so the map in AGENTS.md can't drift: tests/structure.test.ts fails
// when a directory has no note, a note names a path that no longer exists,
// or AGENTS.md holds an older copy of the tree.
//
//   bun scripts/print-tree.ts           print the tree
//   bun scripts/print-tree.ts --write   rewrite the copy in AGENTS.md
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

/**
 * How an annotated directory's own subdirectories are shown. `listed`: each
 * one is shown and must have a note of its own. `pattern`: they share one
 * line (`<Name>/`), because they all follow the same shape. Leave it out to
 * show the directory alone, without what is inside it.
 */
type Children = 'listed' | 'pattern';

interface Entry {
  note: string;
  children?: Children;
}

/** Root-level directories and files, then everything below them, by path. */
export const LAYOUT: Record<string, Entry> = {
  '.github': { note: 'CI, the docs deploy and release-please' },
  api: { note: 'the public-surface report the semver gate compares (bun run api:update)' },
  docs: { note: 'the Astro + Starlight docs site (GitHub Pages)', children: 'listed' },
  'docs/plans': { note: 'design notes for work not done yet' },
  'docs/src': { note: 'the site itself', children: 'listed' },
  'docs/src/components': { note: 'Astro components the pages use (Example, Install)' },
  'docs/src/content': { note: 'the .mdx pages; content/docs/components/ has one per component' },
  'docs/src/examples': { note: 'live examples; each page renders them and shows their ?raw code' },
  'docs/src/lib': { note: 'helpers for the pages (theme tokens)' },
  'docs/src/styles': { note: 'Tailwind entry and docs-only CSS' },
  eslint: {
    note: 'the shared lint standard (base.js), its local rules and their tests',
  },
  scripts: { note: 'build and maintenance scripts: bun scripts/<name>.ts' },
  src: { note: 'the package source; everything but src/test ships', children: 'listed' },
  'src/components': { note: 'one folder per component family', children: 'pattern' },
  'src/components/<Name>': {
    note: '<Name>.tsx + <Name>.test.tsx; pure helpers beside them, each with a test',
  },
  'src/lib': { note: 'pure helpers (<topic>.ts + <topic>.test.ts); never import components' },
  'src/styles': { note: 'theme.css: theme variables, base rules, animations' },
  'src/test': { note: 'shared test setup and helpers (not shipped)' },
  'src/index.ts': { note: 'the package entry, and the only barrel' },
  tests: {
    note: 'cross-cutting suites only: SSR, registry, exports, theme, structure',
    children: 'listed',
  },
  'tests/registry-smoke': { note: 'the app the registry smoke test installs every item into' },
  'AGENTS.md': { note: 'conventions and decisions: read before changing anything' },
  'registry.json': { note: 'the shadcn registry items, built into docs/public/r/' },
  'eslint.config.js': { note: 'lint rules, run by bun run lint' },
};

/** The repository's files: tracked, plus new ones git doesn't ignore. */
export function repoFiles(): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean);
}

/** Every directory that holds a file, with all of its parents. */
function directories(files: string[]): Set<string> {
  const dirs = new Set<string>();
  for (const file of files) {
    const parts = file.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
  }
  return dirs;
}

const parentOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/**
 * What doesn't match LAYOUT: directories it should describe but doesn't, and
 * entries for paths that are gone. Dot-directories at the root other than the
 * annotated ones (an editor's .vscode) are local and skipped.
 */
export function layoutProblems(files: string[]): string[] {
  const dirs = directories(files);
  const exists = (path: string) => dirs.has(path) || files.includes(path);
  const problems: string[] = [];
  for (const [path, entry] of Object.entries(LAYOUT)) {
    if (path.includes('<Name>')) continue;
    if (!exists(path)) problems.push(`${path}: in LAYOUT but not in the repository`);
    if (entry.children === 'pattern' && !(`${path}/<Name>` in LAYOUT)) {
      problems.push(`${path}: its pattern needs a ${path}/<Name> entry`);
    }
  }
  for (const dir of dirs) {
    const parent = parentOf(dir);
    const listedHere = parent === '' ? !dir.startsWith('.') : LAYOUT[parent]?.children === 'listed';
    if (listedHere && !(dir in LAYOUT)) problems.push(`${dir}/: no note in scripts/print-tree.ts`);
  }
  return problems.sort();
}

/** The tree as text, notes aligned in one column. */
export function printTree(files: string[]): string {
  const dirs = directories(files);
  const rows: [prefix: string, label: string, note: string][] = [];
  const childrenOf = (parent: string) =>
    Object.keys(LAYOUT)
      .filter((path) => parentOf(path) === parent)
      // Directories first, then files, each alphabetically, as most file views show them.
      .sort((a, b) => Number(!isDir(a)) - Number(!isDir(b)) || a.localeCompare(b));
  const isDir = (path: string) => dirs.has(path) || path.endsWith('<Name>');
  const walk = (parent: string, indent: string) => {
    const children = childrenOf(parent);
    children.forEach((path, i) => {
      const last = i === children.length - 1;
      const name = path.slice(parent ? parent.length + 1 : 0);
      rows.push([
        `${indent}${last ? '└── ' : '├── '}`,
        isDir(path) ? `${name}/` : name,
        LAYOUT[path]!.note,
      ]);
      walk(path, `${indent}${last ? '    ' : '│   '}`);
    });
  };
  walk('', '');
  const width = Math.max(...rows.map(([prefix, label]) => prefix.length + label.length)) + 2;
  return [
    'flootlets/',
    ...rows.map(([prefix, label, note]) => `${prefix}${label}`.padEnd(width) + note),
  ].join('\n');
}

const START = '<!-- tree:start (bun scripts/print-tree.ts --write) -->';
const END = '<!-- tree:end -->';

/** AGENTS.md's copy of the tree, or undefined if its markers are missing. */
export function treeInAgents(agents: string): string | undefined {
  const start = agents.indexOf(START);
  const end = agents.indexOf(END);
  if (start < 0 || end < start) return undefined;
  return agents
    .slice(start + START.length, end)
    .replace(/^\s*```text\n/, '')
    .replace(/\n```\s*$/, '');
}

if (import.meta.main) {
  const files = repoFiles();
  const problems = layoutProblems(files);
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  const tree = printTree(files);
  if (process.argv.includes('--write')) {
    const agents = readFileSync('AGENTS.md', 'utf8');
    if (treeInAgents(agents) === undefined) throw new Error(`AGENTS.md has no ${START} … ${END}`);
    const start = agents.indexOf(START) + START.length;
    const block = `\n\n\`\`\`text\n${tree}\n\`\`\`\n\n`;
    writeFileSync('AGENTS.md', agents.slice(0, start) + block + agents.slice(agents.indexOf(END)));
  } else {
    console.log(tree);
  }
}
