// Writes, or checks, the report of flootlets' public surface: what an app can
// depend on, so that changing it is a visible decision. It covers four things,
// each of which breaks apps when it is removed or renamed:
//
// - the npm package's exports and their types, read from src/index.ts with
//   the TypeScript compiler (with tsconfig.build.json's options, so the types
//   are the ones dist/types ships), including each props interface's props
//   and each cva config's variant names;
// - the shadcn registry: each item's name, the paths its files are copied to,
//   and the npm packages `npx shadcn add` installs with it;
// - the theme's CSS custom properties, in src/styles/theme.css;
// - the `data-slot` names the components render, which are documented as a
//   styling hook.
//
// The report is committed (api/flootlets.api.json), so a pull request's diff
// shows every change to the surface, and scripts/api-diff.ts compares the
// report at a PR's base with the one on its head to decide whether the PR is
// breaking. `--check` fails when the committed report is stale.
//
//   bun scripts/api-report.ts           print the report
//   bun scripts/api-report.ts --write   write api/flootlets.api.json (bun run api:update)
//   bun scripts/api-report.ts --check   fail if it is stale (bun run api:check)
//
// The TypeScript compiler API is used rather than @microsoft/api-extractor:
// api-extractor brings its own TypeScript (6.0 at 7.61), not the 5.9 this
// package is built with, and its report is text, while the gate needs each
// prop and variant as data to tell an addition from a removal.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { format, resolveConfig } from 'prettier';
import ts from 'typescript';

import {
  type ApiExport,
  type ApiMember,
  type ApiParam,
  type ApiRegistryItem,
  type ApiReport,
  type ApiSignature,
  REPORT_FILE,
  splitUnion,
} from './api-diff';
import { buildRegistry } from './build-registry';

const PRINT: ts.TypeFormatFlags =
  ts.TypeFormatFlags.NoTruncation |
  ts.TypeFormatFlags.UseSingleQuotesForStringLiteralType |
  ts.TypeFormatFlags.WriteArrowStyleSignature;

/**
 * A type's text with its top-level union members sorted and de-duplicated.
 * TypeScript prints a union in the order it happened to create the member
 * types, which can change when unrelated code changes; sorting keeps the
 * report from changing when the type hasn't.
 */
export const normaliseUnion = (text: string): string =>
  [...new Set(splitUnion(text))].sort().join(' | ');

/** Collapses the whitespace in source text, so reformatting a declaration doesn't change the report. */
const squash = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/([(<]) /g, '$1')
    .replace(/,? ([)>])/g, '$1');

/** Sorts an object's keys, so the report's order never depends on declaration order. */
function sorted<T>(entries: [string, T][]): Record<string, T> {
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** The exports of src/index.ts and their types. */
export function readExports(entry = 'src/index.ts'): Record<string, ApiExport> {
  const config = ts.getParsedCommandLineOfConfigFile(
    'tsconfig.build.json',
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (d) => {
        throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
      },
    },
  );
  if (!config) throw new Error('tsconfig.build.json could not be read');
  const program = ts.createProgram([resolve(entry)], { ...config.options, noEmit: true });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(resolve(entry));
  const moduleSymbol = source && checker.getSymbolAtLocation(source);
  if (!moduleSymbol) throw new Error(`${entry} has no exports`);
  const packageRoot = resolve('src') + '/';

  const inPackage = (decl: ts.Declaration) => decl.getSourceFile().fileName.startsWith(packageRoot);
  // Types are printed as they would be written in the export's own file, so
  // names keep the qualifier that file uses (`JSX.Element`, not `Element`).
  let scope: ts.Node | undefined;
  // A type only reachable through a module path prints as import("/abs/path").X;
  // the path differs between machines, so only the name is kept.
  const print = (type: ts.Type, flags: ts.TypeFormatFlags = PRINT) =>
    normaliseUnion(checker.typeToString(type, scope, flags).replace(/import\("[^"]*"\)\./g, ''));
  const resolveAlias = (symbol: ts.Symbol) =>
    symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;

  /**
   * The properties of `type`. With `ownOnly`, only those flootlets declares:
   * the ones an interface inherits from outside (every HTML attribute) are
   * left to its `bases`, which name where they come from.
   */
  const membersOf = (type: ts.Type, ownOnly = true): Record<string, ApiMember> =>
    sorted(
      checker
        .getPropertiesOfType(type)
        // A property with no declaration was made by a mapped type over one of
        // ours (cva's VariantProps), so it is ours too.
        .filter((p) => !ownOnly || !p.declarations?.length || p.declarations.some(inPackage))
        .map((p): [string, ApiMember] => [
          p.name,
          {
            type: print(checker.getTypeOfSymbol(p)),
            optional: (p.flags & ts.SymbolFlags.Optional) !== 0,
          },
        ]),
    );

  /** The outside types a declaration builds on, following flootlets' own types through. */
  const basesOf = (decl: ts.Declaration, seen = new Set<ts.Node>()): string[] => {
    if (seen.has(decl)) return [];
    seen.add(decl);
    const fromReference = (node: ts.Node, name: ts.Node): string[] => {
      const symbol = checker.getSymbolAtLocation(name);
      const own = symbol && resolveAlias(symbol).declarations?.filter(inPackage);
      return own?.length ? own.flatMap((d) => basesOf(d, seen)) : [squash(node.getText())];
    };
    const walk = (node: ts.TypeNode): string[] => {
      if (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node)) {
        return node.types.flatMap(walk);
      }
      if (ts.isParenthesizedTypeNode(node)) return walk(node.type);
      if (ts.isTypeReferenceNode(node)) return fromReference(node, node.typeName);
      return [];
    };
    if (ts.isInterfaceDeclaration(decl)) {
      return (decl.heritageClauses ?? []).flatMap((clause) =>
        clause.types.flatMap((t) => fromReference(t, t.expression)),
      );
    }
    if (ts.isTypeAliasDeclaration(decl)) return walk(decl.type);
    return [];
  };

  /**
   * Whether a parameter's type is an object flootlets doesn't name, so its
   * properties are listed instead of its text. A cva function's options are
   * `ConfigVariants<…> & ClassProp`, which TypeScript spreads into a union of
   * intersections (ClassProp is a union); listing the properties shows each
   * variant by name.
   */
  const isUnnamedObject = (type: ts.Type): boolean => {
    if (type.aliasSymbol?.declarations?.some(inPackage)) return false;
    if (type.isUnion()) {
      // An optional parameter's `| undefined` doesn't make it any less an object.
      const defined = type.types.filter(
        (t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)),
      );
      return defined.length > 0 && defined.every(isUnnamedObject);
    }
    return (
      type.isIntersection() ||
      ((type.flags & ts.TypeFlags.Object) !== 0 &&
        ['__type', '__object'].includes(type.symbol?.name ?? '') &&
        type.getCallSignatures().length === 0)
    );
  };

  const typeParameters = (decl: ts.InterfaceDeclaration | ts.TypeAliasDeclaration | undefined) => {
    const params = decl && ts.getEffectiveTypeParameterDeclarations(decl);
    return params?.length ? squash(`<${params.map((p) => p.getText()).join(', ')}>`) : undefined;
  };

  const signature = (sig: ts.Signature): ApiSignature => {
    const params = sig.getParameters().map((p): ApiParam => {
      const decl = p.valueDeclaration;
      const param = decl && ts.isParameter(decl) ? decl : undefined;
      const type = checker.getTypeOfSymbol(p);
      const optional = !!param && (!!param.questionToken || !!param.initializer);
      const rest = !!param?.dotDotDotToken;
      return {
        name: p.name,
        optional,
        ...(rest ? { rest } : {}),
        // An unnamed object has no bases to name, so every property is listed.
        // A union with undefined has no properties of its own, hence NonNullable.
        ...(isUnnamedObject(type)
          ? { members: membersOf(checker.getNonNullableType(type), false) }
          : { type: print(type) }),
      };
    });
    const typeParams = sig.getTypeParameters();
    return {
      ...(typeParams?.length
        ? { typeParameters: `<${typeParams.map((t) => checker.typeToString(t)).join(', ')}>` }
        : {}),
      params,
      returns: print(sig.getReturnType()),
    };
  };

  const describe = (symbol: ts.Symbol): ApiExport => {
    const kinds: string[] = [];
    scope = symbol.declarations?.[0];
    const out: Omit<ApiExport, 'kind'> = {};
    const flags = symbol.flags;
    if (flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable)) {
      kinds.push(flags & ts.SymbolFlags.Function ? 'function' : 'const');
      const type = checker.getTypeOfSymbol(symbol);
      const signatures = type.getCallSignatures();
      if (signatures.length) out.signatures = signatures.map(signature);
      const members = membersOf(type);
      if (Object.keys(members).length) out.members = members;
      if (!signatures.length && !Object.keys(members).length) out.type = print(type);
    }
    if (flags & ts.SymbolFlags.Class) kinds.push('class');
    if (flags & ts.SymbolFlags.Enum) kinds.push('enum');
    if (flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias)) {
      const decl = symbol.declarations?.find(
        (d): d is ts.InterfaceDeclaration | ts.TypeAliasDeclaration =>
          ts.isInterfaceDeclaration(d) || ts.isTypeAliasDeclaration(d),
      );
      kinds.push(flags & ts.SymbolFlags.Interface ? 'interface' : 'type');
      const type = checker.getDeclaredTypeOfSymbol(symbol);
      const objectLike =
        (type.flags & ts.TypeFlags.Object) !== 0 ||
        type.isIntersection() ||
        (type.isUnion() &&
          type.types.every((t) => (t.flags & ts.TypeFlags.Object) !== 0 || t.isIntersection()));
      const tp = typeParameters(decl);
      if (tp) out.typeParameters = tp;
      if (objectLike) {
        out.members = membersOf(type);
        const bases = [...new Set(decl ? basesOf(decl) : [])].sort();
        if (bases.length) out.bases = bases;
      } else {
        // An alias of a non-object (a union of literals): InTypeAlias prints
        // what it stands for, not its own name, so a change to it shows.
        out.type = print(type, PRINT | ts.TypeFormatFlags.InTypeAlias);
      }
    }
    if (!kinds.length) throw new Error(`${symbol.name}: unknown kind of export`);
    return { kind: kinds.join('+'), ...out };
  };

  return sorted(
    checker
      .getExportsOfModule(moduleSymbol)
      .map((s): [string, ApiExport] => [s.name, describe(resolveAlias(s))]),
  );
}

/** Each registry item's copied file paths and npm dependencies, from the same build as docs/public/r. */
export function readRegistrySurface(): Record<string, ApiRegistryItem> {
  return sorted(
    buildRegistry().map((item): [string, ApiRegistryItem] => [
      item.name,
      {
        type: item.type,
        files: (item.files ?? []).map((f) => f.path).sort(),
        dependencies: [...(item.dependencies ?? [])].sort(),
      },
    ]),
  );
}

/**
 * Every CSS custom property a stylesheet declares, wherever it is declared
 * (`:root`, `.dark`, `@theme inline`), without its value: values are for
 * themes to change, names are what apps and their themes refer to.
 *
 * @example
 * ```ts
 * themeVariables(':root { --primary: red; color: var(--ring); }'); // ['--primary']
 * ```
 */
export function themeVariables(css: string): string[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...new Set([...source.matchAll(/(?<![\w-])(--[\w-]+)\s*:/g)].map((m) => m[1]!))].sort();
}

/**
 * The `data-slot` names in one source file's JSX. Throws on a `data-slot`
 * that isn't a string literal: the report would silently miss a computed
 * name, and every slot today is written out whole.
 *
 * @example
 * ```ts
 * dataSlots('<div data-slot="card" />', 'Card.tsx'); // ['card']
 * ```
 */
export function dataSlots(code: string, fileName: string): string[] {
  const file = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const literal = (node: ts.Node | undefined): string | undefined => {
    if (!node) return undefined;
    if (ts.isJsxExpression(node)) return literal(node.expression);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    return undefined;
  };
  const visit = (node: ts.Node) => {
    const name = ts.isJsxAttribute(node)
      ? node.name.getText()
      : ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name)
        ? node.name.text
        : undefined;
    if (name === 'data-slot') {
      const value = literal((node as ts.JsxAttribute | ts.PropertyAssignment).initializer);
      if (value === undefined) {
        const { line } = file.getLineAndCharacterOfPosition(node.getStart());
        throw new Error(`${fileName}:${line + 1}: data-slot must be a string literal`);
      }
      found.push(value);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** The shipped source files: everything in src but tests and src/test, as tsconfig.build.json has it. */
function shippedSources(dir = 'src'): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory())
      return path === join('src', 'test') ? [] : shippedSources(path);
    return /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) ? [path] : [];
  });
}

/** The whole report, read from the working tree. */
export function readReport(): ApiReport {
  return {
    exports: readExports(),
    registry: readRegistrySurface(),
    themeVariables: themeVariables(readFileSync('src/styles/theme.css', 'utf8')),
    dataSlots: [
      ...new Set(shippedSources().flatMap((f) => dataSlots(readFileSync(f, 'utf8'), f))),
    ].sort(),
  };
}

/** The report as the committed file holds it: JSON, formatted by the repo's Prettier config. */
export async function formatReport(report: ApiReport): Promise<string> {
  const options = await resolveConfig(REPORT_FILE);
  return format(JSON.stringify(report), { ...options, filepath: REPORT_FILE });
}

if (import.meta.main) {
  const text = await formatReport(readReport());
  if (process.argv.includes('--write')) {
    writeFileSync(REPORT_FILE, text);
    console.log(`wrote ${REPORT_FILE}`);
  } else if (process.argv.includes('--check')) {
    let committed = '';
    try {
      committed = readFileSync(REPORT_FILE, 'utf8');
    } catch {
      // A missing report is reported as stale, below.
    }
    if (committed !== text) {
      console.error(
        `${REPORT_FILE} is out of date: the public surface changed.\n` +
          'Run `bun run api:update` and commit the change; the diff shows what changed.',
      );
      process.exit(1);
    }
    console.log(`${REPORT_FILE} is current`);
  } else {
    process.stdout.write(text);
  }
}
