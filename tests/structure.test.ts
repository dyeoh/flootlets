// Checks the file layout AGENTS.md describes, so it holds without anyone
// having to remember it: a component's folder holds everything about it,
// helpers in src/lib stay pure, tests/ holds only suites that span the whole
// package. Both humans and agents find a file by guessing its path; every
// exception to the pattern makes that guess wrong. How names are spelt
// (PascalCase components, kebab-case everything else) is checked by the lint
// rules (check-file, in eslint/base.js); this checks where files are.
import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { layoutProblems, printTree, repoFiles, treeInAgents } from '../scripts/print-tree';

const files = repoFiles();

/** Files directly inside `dir` (not in its subdirectories). */
const filesIn = (dir: string) =>
  files.filter((f) => f.startsWith(`${dir}/`) && !f.slice(dir.length + 1).includes('/'));

/** Names of the directories directly inside `dir`. */
const dirsIn = (dir: string) => [
  ...new Set(
    files
      .filter((f) => f.startsWith(`${dir}/`) && f.slice(dir.length + 1).includes('/'))
      .map((f) => f.slice(dir.length + 1).split('/')[0]!),
  ),
];

const name = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const isTest = (path: string) => /\.test\.tsx?$/.test(path);
const isModule = (path: string) => /\.tsx?$/.test(path) && !isTest(path);
/** `terrain.test.tsx` → `terrain`. */
const testedStem = (path: string) => name(path).replace(/\.test\.tsx?$/, '');
const stem = (path: string) => name(path).replace(/\.tsx?$/, '');

/**
 * Component folders that hold no component of their own. Field is the props
 * and classes every form component shares; it would belong in src/lib, but
 * its registry item copies it to `registry/flootlets/ui/field.ts`, and moving
 * it would move that path in every app that installed it.
 */
const HELPER_FOLDERS: Record<string, string> = { Field: 'field' };

/**
 * Modules with no test beside them. Both only mean something rendered inside
 * a component, where those components' tests, the axe checks and
 * tests/classes.test.ts cover them.
 */
const UNTESTED = new Set(['src/lib/classes.ts', 'src/lib/icons.tsx']);

/** A module's test, `<stem>.test.ts` or `.tsx`, beside it. */
const hasTest = (module: string) =>
  files.some(
    (f) =>
      isTest(f) && f.startsWith(module.replace(/[^/]+$/, '')) && testedStem(f) === stem(module),
  );

describe('src/components', () => {
  test('holds only component folders', () => {
    expect(filesIn('src/components')).toEqual([]);
  });

  describe.each(dirsIn('src/components'))('%s/', (folder) => {
    const dir = `src/components/${folder}`;
    const own = filesIn(dir);
    const helperStem = HELPER_FOLDERS[folder];

    test('has its component file, named after the folder, and its test', () => {
      const main = helperStem ?? folder;
      expect(
        own.some((f) => stem(f) === main && isModule(f)),
        `${dir}/${main}.tsx`,
      ).toBe(true);
      expect(
        own.some((f) => isTest(f) && testedStem(f) === main),
        `${dir}/${main}.test.tsx`,
      ).toBe(true);
    });

    test('keeps helpers flat beside the component, each with a test', () => {
      expect(dirsIn(dir), `${dir} has subfolders`).toEqual([]);
      for (const file of own.filter(isModule)) {
        if (stem(file) === folder) continue;
        expect(hasTest(file), `${file} needs a test beside it`).toBe(true);
      }
    });

    test('has a module for every test file and nothing else', () => {
      for (const file of own) {
        expect(file, `${file}: only .ts and .tsx belong in a component folder`).toMatch(/\.tsx?$/);
        if (isTest(file)) {
          const module = own.find((f) => isModule(f) && stem(f) === testedStem(file));
          expect(module, `${file} tests no module in ${dir}`).toBeDefined();
        }
      }
    });
  });
});

describe('src/lib', () => {
  const own = filesIn('src/lib');

  test('is flat, and every module has its test beside it', () => {
    expect(dirsIn('src/lib')).toEqual([]);
    for (const file of own) {
      expect(file).toMatch(/\.tsx?$/);
      if (isModule(file) && !UNTESTED.has(file)) {
        expect(hasTest(file), `${file} needs a test beside it`).toBe(true);
      }
      if (isTest(file)) {
        expect(
          own.some((f) => isModule(f) && stem(f) === testedStem(file)),
          file,
        ).toBe(true);
      }
    }
  });

  test('never imports from src/components', () => {
    // A helper that reaches into a component can't be copied, tested or
    // reused without it, and the two would import each other in a cycle.
    for (const file of own) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/from '\.\.\/components\//);
    }
  });
});

test('src/test holds shared setup and helpers, not tests', () => {
  for (const file of files.filter((f) => f.startsWith('src/test/'))) {
    expect(isTest(file), `${file} is a test: put it beside what it tests`).toBe(false);
  }
});

describe('tests/', () => {
  const own = filesIn('tests');

  test('holds only suites the test projects run', () => {
    expect(dirsIn('tests')).toEqual(['registry-smoke']);
    for (const file of own) {
      // The dom project runs tests/**/*.test.ts and the ssr project
      // tests/**/*.ssr.test.tsx, so any other test file here would never run.
      expect(file, `${file} would run in neither test project`).toMatch(
        /^tests\/[^/]+(\.ssr\.test\.tsx|\.test\.ts)$/,
      );
    }
  });

  test('reaches the package only through its entry, as an app does', () => {
    // A suite importing one component's file is that component's unit test,
    // which belongs beside it in src/components.
    for (const file of own) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/from '\.\.\/src\/[^']+'/);
    }
  });
});

test('scripts are TypeScript, or shell for git hooks', () => {
  for (const file of filesIn('scripts')) expect(file).toMatch(/\.(ts|sh)$/);
});

test('every local lint rule has its RuleTester test beside it', () => {
  // A lint rule with no test is a rule nobody knows the reach of: what it
  // reports, and what it is meant to let through.
  const rules = filesIn('eslint/rules').filter((f) => f.endsWith('.js'));
  expect(rules.length).toBeGreaterThan(0);
  for (const rule of rules) {
    expect(files, `${rule} needs a test`).toContain(rule.replace(/\.js$/, '.test.ts'));
  }
});

test('there are no barrels besides the package entry', () => {
  // A barrel hides where a name really lives, so both readers and the
  // registry build would have to follow one more hop.
  const barrels = files.filter((f) => /(^|\/)index\.tsx?$/.test(f) && f !== 'src/index.ts');
  expect(barrels).toEqual([]);
});

describe('the layout map in AGENTS.md', () => {
  test('describes every directory, and only ones that exist', () => {
    expect(layoutProblems(files)).toEqual([]);
  });

  test('is current: run `bun scripts/print-tree.ts --write` after changing the layout', () => {
    expect(treeInAgents(readFileSync('AGENTS.md', 'utf8'))).toBe(printTree(files));
  });
});
