import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, it } from 'vitest';

import rule from './no-render-time-browser-globals.js';

// RuleTester declares its cases through whatever describe/it it is given.
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const options = [{ globals: ['window', 'document', 'matchMedia', 'localStorage'] }];

tester.run('no-render-time-browser-globals', rule, {
  valid: [
    // onSettled, effects and event handlers run only in the browser.
    {
      code: 'function Box() { onSettled(() => { window.scrollTo(0, 0); }); return <div />; }',
      options,
    },
    {
      code: 'function Box() { createEffect(() => 1, () => document.title); return <div />; }',
      options,
    },
    { code: 'const Box = () => <button onClick={() => localStorage.clear()} />;', options },
    // A handler declared in the body runs when it is called, not while rendering.
    {
      code: 'function Box() { const close = () => window.close(); return <button onClick={close} />; }',
      options,
    },
    // `typeof` is the guard itself, and is safe anywhere.
    { code: "const isBrowser = typeof window !== 'undefined';", options },
    // Locally declared names aren't the globals.
    { code: 'function f(document) { return document.title; }', options },
    { code: 'const window = 1; export const x = window;', options },
    // Type positions don't run.
    { code: 'let w: Window; export type D = typeof document;', options },
    // Names that aren't configured are ignored.
    { code: 'export const t = setTimeout;', options },
  ],
  invalid: [
    {
      code: 'const width = window.innerWidth;',
      options,
      errors: [{ messageId: 'moduleScope', data: { name: 'window' } }],
    },
    {
      code: 'function Box() { const title = document.title; return <div>{title}</div>; }',
      options,
      errors: [{ messageId: 'componentBody', data: { name: 'document', component: 'Box' } }],
    },
    {
      // JSX in the body is rendered on the server too.
      code: 'const Box = () => <div>{window.innerWidth}</div>;',
      options,
      errors: [{ messageId: 'componentBody', data: { name: 'window', component: 'Box' } }],
    },
    {
      // A memo computes during render, so its value differs between server and browser.
      code: "function Box() { const dark = createMemo(() => matchMedia('(prefers-color-scheme: dark)').matches); return <div />; }",
      options,
      errors: [{ messageId: 'renderTime', data: { name: 'matchMedia', callee: 'createMemo' } }],
    },
    {
      code: "function Box() { const [v] = createSignal(() => localStorage.getItem('v')); return <div />; }",
      options,
      errors: [{ messageId: 'renderTime', data: { name: 'localStorage', callee: 'createSignal' } }],
    },
  ],
});
