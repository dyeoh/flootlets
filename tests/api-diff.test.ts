// Pins the semver gate's rules (scripts/api-diff.ts): which changes to the
// public surface are breaking, and when a PR title has to say so. Each test
// starts from one small report and changes one thing.
import { describe, expect, test } from 'vitest';

import {
  type ApiReport,
  type Change,
  compareReports,
  isMarkedBreaking,
  splitUnion,
  verdict,
} from '../scripts/api-diff';

function base(): ApiReport {
  return {
    exports: {
      Button: {
        kind: 'function',
        signatures: [
          {
            params: [{ name: 'props', optional: false, type: 'ButtonProps' }],
            returns: 'JSX.Element',
          },
        ],
      },
      ButtonProps: {
        kind: 'interface',
        members: {
          loading: { type: 'boolean | undefined', optional: true },
          size: { type: "'lg' | 'sm' | null | undefined", optional: true },
        },
        bases: ['JSX.ButtonHTMLAttributes<HTMLButtonElement>'],
      },
      buttonVariants: {
        kind: 'const',
        signatures: [
          {
            params: [
              {
                name: 'props',
                optional: true,
                members: {
                  variant: { type: "'default' | 'ghost' | null | undefined", optional: true },
                },
              },
            ],
            returns: 'string',
          },
        ],
      },
      Money: {
        kind: 'interface',
        members: {
          amount: { type: 'number', optional: false },
          currency: { type: 'string', optional: false },
        },
      },
      Space: { kind: 'type', type: '1 | 2' },
      formatMoney: {
        kind: 'function',
        signatures: [
          {
            params: [
              { name: 'money', optional: false, type: 'Money' },
              { name: 'locale', optional: true, type: 'string' },
            ],
            returns: 'string',
          },
        ],
      },
      Carousel: {
        kind: 'const',
        signatures: [
          {
            params: [{ name: 'props', optional: false, type: 'CarouselProps' }],
            returns: 'JSX.Element',
          },
        ],
        members: { Item: { type: '(props: CarouselItemProps) => JSX.Element', optional: false } },
      },
    },
    registry: {
      button: {
        type: 'registry:ui',
        files: ['registry/flootlets/ui/button.tsx'],
        dependencies: ['class-variance-authority@^0.7.1'],
      },
      select: {
        type: 'registry:ui',
        files: ['registry/flootlets/ui/select.tsx'],
        dependencies: ['@kobalte/core@^2.1.1'],
      },
    },
    themeVariables: ['--primary', '--ring'],
    dataSlots: ['button', 'button-label'],
  };
}

/** The changes after `edit` is applied to a copy of the base report. */
function changesAfter(edit: (report: ApiReport) => void): Change[] {
  const head = base();
  edit(head);
  return compareReports(base(), head);
}

const breaking = (changes: Change[]) => changes.filter((c) => c.breaking);

test('identical reports have no changes', () => {
  expect(compareReports(base(), base())).toEqual([]);
});

describe('exports', () => {
  test('removing one is breaking, adding one is not', () => {
    expect(changesAfter((r) => delete r.exports.Space)).toEqual([
      { breaking: true, where: 'Space', what: 'export removed' },
    ]);
    expect(changesAfter((r) => (r.exports.Badge = { kind: 'function', signatures: [] }))).toEqual([
      { breaking: false, where: 'Badge', what: 'export added' },
    ]);
  });

  test('a rename is a removal and an addition, so it is breaking', () => {
    const changes = changesAfter((r) => {
      r.exports.Gap = r.exports.Space!;
      delete r.exports.Space;
    });
    expect(breaking(changes)).toEqual([{ breaking: true, where: 'Space', what: 'export removed' }]);
  });

  test('changing its kind is breaking', () => {
    const changes = changesAfter((r) => (r.exports.Money!.kind = 'type'));
    expect(breaking(changes)).toHaveLength(1);
  });

  test("any change to a plain type alias's type is breaking, even a widening", () => {
    expect(breaking(changesAfter((r) => (r.exports.Space!.type = '1 | 2 | 3')))).toHaveLength(1);
  });
});

describe('props (types named *Props)', () => {
  test('removing a prop is breaking', () => {
    expect(changesAfter((r) => delete r.exports.ButtonProps!.members!.loading)).toEqual([
      { breaking: true, where: 'ButtonProps.loading', what: 'removed' },
    ]);
  });

  test('adding an optional prop is not breaking; a required one is', () => {
    expect(
      changesAfter(
        (r) =>
          (r.exports.ButtonProps!.members!.icon = { type: 'string | undefined', optional: true }),
      ),
    ).toEqual([{ breaking: false, where: 'ButtonProps.icon', what: 'added (optional)' }]);
    expect(
      breaking(
        changesAfter(
          (r) => (r.exports.ButtonProps!.members!.icon = { type: 'string', optional: false }),
        ),
      ),
    ).toHaveLength(1);
  });

  test('a new variant value widens the prop, which is not breaking', () => {
    const changes = changesAfter(
      (r) => (r.exports.ButtonProps!.members!.size!.type = "'lg' | 'md' | 'sm' | null | undefined"),
    );
    expect(changes).toHaveLength(1);
    expect(changes[0]!.breaking).toBe(false);
  });

  test('removing or renaming a variant value narrows the prop, which is breaking', () => {
    const changes = changesAfter(
      (r) => (r.exports.ButtonProps!.members!.size!.type = "'large' | 'sm' | null | undefined"),
    );
    expect(breaking(changes)).toHaveLength(1);
  });

  test('a prop becoming required is breaking; becoming optional is not', () => {
    const required = changesAfter((r) => {
      r.exports.ButtonProps!.members!.loading = { type: 'boolean', optional: false };
    });
    expect(required).toEqual([
      { breaking: true, where: 'ButtonProps.loading', what: 'now required' },
    ]);
    // Read the other way round, the same edit makes `loading` optional again.
    const before = base();
    before.exports.ButtonProps!.members!.loading = { type: 'boolean', optional: false };
    expect(compareReports(before, base())).toEqual([
      { breaking: false, where: 'ButtonProps.loading', what: 'now optional' },
    ]);
  });

  test('a member of any other type becoming optional is breaking', () => {
    const changes = changesAfter((r) => {
      r.exports.Money!.members!.currency = { type: 'string | undefined', optional: true };
    });
    expect(changes).toEqual([{ breaking: true, where: 'Money.currency', what: 'now optional' }]);
  });

  test('dropping an inherited set of attributes is breaking; adding one to props is not', () => {
    expect(breaking(changesAfter((r) => (r.exports.ButtonProps!.bases = [])))).toHaveLength(1);
    const added = changesAfter((r) => r.exports.ButtonProps!.bases!.push('AriaAttributes'));
    expect(added).toHaveLength(1);
    expect(added[0]!.breaking).toBe(false);
  });
});

describe('other types (read by apps as well as passed in)', () => {
  test('widening a member is breaking', () => {
    expect(
      breaking(changesAfter((r) => (r.exports.Money!.members!.amount!.type = 'number | string'))),
    ).toHaveLength(1);
  });

  test('adding an optional member is not breaking; a required one is', () => {
    expect(
      breaking(
        changesAfter(
          (r) => (r.exports.Money!.members!.note = { type: 'string | undefined', optional: true }),
        ),
      ),
    ).toEqual([]);
    expect(
      breaking(
        changesAfter((r) => (r.exports.Money!.members!.note = { type: 'string', optional: false })),
      ),
    ).toHaveLength(1);
  });

  test("removing a function's property (a compound component's part) is breaking", () => {
    expect(changesAfter((r) => delete r.exports.Carousel!.members!.Item)).toEqual([
      { breaking: true, where: 'Carousel.Item', what: 'removed' },
    ]);
  });
});

describe('functions', () => {
  const sig = (r: ApiReport, name: string) => r.exports[name]!.signatures![0]!;

  test('removing a parameter is breaking; adding an optional one is not', () => {
    expect(breaking(changesAfter((r) => sig(r, 'formatMoney').params.pop()))).toHaveLength(1);
    const added = changesAfter((r) =>
      sig(r, 'formatMoney').params.push({ name: 'digits', optional: true, type: 'number' }),
    );
    expect(breaking(added)).toEqual([]);
    expect(added).toHaveLength(1);
  });

  test('adding a required parameter is breaking', () => {
    const changes = changesAfter((r) =>
      sig(r, 'formatMoney').params.push({ name: 'digits', optional: false, type: 'number' }),
    );
    expect(breaking(changes)).toHaveLength(1);
  });

  test('renaming a parameter is not breaking; changing its type is', () => {
    expect(breaking(changesAfter((r) => (sig(r, 'formatMoney').params[1]!.name = 'lang')))).toEqual(
      [],
    );
    expect(
      breaking(changesAfter((r) => (sig(r, 'formatMoney').params[1]!.type = 'Intl.Locale'))),
    ).toHaveLength(1);
  });

  test('widening a parameter is not breaking; changing the return type is', () => {
    expect(
      breaking(
        changesAfter((r) => (sig(r, 'formatMoney').params[1]!.type = 'Intl.Locale | string')),
      ),
    ).toEqual([]);
    expect(
      breaking(changesAfter((r) => (sig(r, 'formatMoney').returns = 'string | undefined'))),
    ).toHaveLength(1);
  });

  test('a new cva variant value is not breaking; a removed one is', () => {
    const variant = (r: ApiReport) => sig(r, 'buttonVariants').params[0]!.members!.variant!;
    expect(
      breaking(
        changesAfter((r) => (variant(r).type = "'default' | 'ghost' | 'link' | null | undefined")),
      ),
    ).toEqual([]);
    expect(
      breaking(changesAfter((r) => (variant(r).type = "'default' | null | undefined"))),
    ).toHaveLength(1);
  });

  test('a removed cva variant (a whole option) is breaking', () => {
    const changes = changesAfter(
      (r) => delete sig(r, 'buttonVariants').params[0]!.members!.variant,
    );
    expect(breaking(changes)).toHaveLength(1);
  });

  test('adding or removing an overload is breaking', () => {
    const changes = changesAfter((r) =>
      r.exports.formatMoney!.signatures!.push({ params: [], returns: 'string' }),
    );
    expect(breaking(changes)).toHaveLength(1);
  });
});

describe('registry', () => {
  test('removing an item is breaking, adding one is not', () => {
    expect(changesAfter((r) => delete r.registry.select)).toEqual([
      { breaking: true, where: 'registry item select', what: 'removed' },
    ]);
    expect(
      changesAfter(
        (r) => (r.registry.badge = { type: 'registry:ui', files: ['b.tsx'], dependencies: [] }),
      ),
    ).toEqual([{ breaking: false, where: 'registry item badge', what: 'added' }]);
  });

  test('moving a file target is breaking; adding a file is not', () => {
    expect(
      breaking(changesAfter((r) => (r.registry.button!.files = ['registry/flootlets/ui/btn.tsx']))),
    ).toHaveLength(1);
    expect(
      breaking(changesAfter((r) => r.registry.button!.files.push('registry/flootlets/ui/x.ts'))),
    ).toEqual([]);
  });

  test('changing its type is breaking', () => {
    expect(breaking(changesAfter((r) => (r.registry.button!.type = 'registry:lib')))).not.toEqual(
      [],
    );
  });

  test('a dependency range is breaking only when its major (or 0.x minor) changes', () => {
    const range = (dep: string) =>
      breaking(changesAfter((r) => (r.registry.select!.dependencies = [dep])));
    expect(range('@kobalte/core@^2.3.0')).toEqual([]);
    expect(range('@kobalte/core@^3.0.0')).toHaveLength(1);
    const cva = (dep: string) =>
      breaking(changesAfter((r) => (r.registry.button!.dependencies = [dep])));
    expect(cva('class-variance-authority@^0.7.2')).toEqual([]);
    expect(cva('class-variance-authority@^0.8.0')).toHaveLength(1);
    expect(cva('class-variance-authority@latest')).toHaveLength(1);
  });

  test('adding or dropping a dependency is not breaking', () => {
    expect(breaking(changesAfter((r) => (r.registry.select!.dependencies = [])))).toEqual([]);
    expect(
      breaking(changesAfter((r) => r.registry.select!.dependencies.push('clsx@^2.1.1'))),
    ).toEqual([]);
  });
});

describe('theme variables and data-slots', () => {
  test('renaming a theme variable is breaking', () => {
    const changes = changesAfter((r) => (r.themeVariables = ['--brand', '--ring']));
    expect(changes).toEqual([
      { breaking: true, where: 'theme variable --primary', what: 'removed' },
      { breaking: false, where: 'theme variable --brand', what: 'added' },
    ]);
  });

  test('removing a data-slot is breaking, adding one is not', () => {
    expect(breaking(changesAfter((r) => (r.dataSlots = ['button'])))).toHaveLength(1);
    expect(breaking(changesAfter((r) => r.dataSlots.push('button-icon')))).toEqual([]);
  });
});

describe('isMarkedBreaking', () => {
  test.each([
    ['feat!: drop loading', true],
    ['feat(button)!: drop loading', true],
    ['fix(theme)!: rename --primary', true],
    ['  refactor!: move files', true],
    ['feat: add a size', false],
    ['feat(button): drop loading!', false],
    ['feat(button) !: spaced', false],
    ['BREAKING: feat drop loading', false],
    ['', false],
  ])('%j → %s', (title, marked) => {
    expect(isMarkedBreaking(title)).toBe(marked);
  });
});

describe('verdict', () => {
  const removed = changesAfter((r) => delete r.exports.ButtonProps!.members!.loading);
  const added = changesAfter(
    (r) => (r.exports.ButtonProps!.members!.icon = { type: 'string | undefined', optional: true }),
  );

  test('fails a breaking change without `!`, listing what broke and how to mark it', () => {
    const result = verdict(removed, 'feat(button): simplify');
    expect(result.pass).toBe(false);
    expect(result.message).toContain('ButtonProps.loading: removed');
    expect(result.message).toContain('`feat(button)!: …`');
  });

  test('passes the same change with `!`', () => {
    expect(verdict(removed, 'feat(button)!: simplify').pass).toBe(true);
  });

  test('passes non-breaking changes with or without `!`', () => {
    expect(verdict(added, 'feat(button): add icon').pass).toBe(true);
    expect(verdict(added, 'feat(button)!: add icon').pass).toBe(true);
    expect(verdict([], 'chore: nothing').pass).toBe(true);
  });
});

test('splitUnion splits only at the top level', () => {
  expect(splitUnion("'a|b' | ((x: 1 | 2) => void) | Map<string, 1 | 2> | { a: 1 | 2 }")).toEqual([
    "'a|b'",
    '((x: 1 | 2) => void)',
    'Map<string, 1 | 2>',
    '{ a: 1 | 2 }',
  ]);
});
