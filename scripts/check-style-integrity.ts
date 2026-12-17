import assert from 'node:assert/strict';

import { Glob } from 'bun';

import {
  dataAppStyleClasses,
  dataAppStyleTokens,
} from '@/packages/data-app-react/src/style-contract.ts';
// Data app UI builds on the visualization package's tokens, controls, and charts.
const uiPackages = 'packages/{data-app-react,data-app-visualization}';
const files = await Array.fromAsync(
  new Glob(`${uiPackages}/src/**/*.css`).scan('.')
);
const sources = await Promise.all(files.map(path => Bun.file(path).text()));
const tokenConsumers = await Promise.all(
  (
    await Array.fromAsync(new Glob(`${uiPackages}/src/**/*.{ts,tsx}`).scan('.'))
  ).map(path => Bun.file(path).text())
);
const styles = [...sources, ...tokenConsumers].join('\n');
const definitions = new Set(
  sources.flatMap(source =>
    [...source.matchAll(/(--atbl-[\w-]+)\s*:/g)].map(match => match[1])
  )
);
for (const [index, source] of sources.entries()) {
  for (const match of source.matchAll(/var\(\s*(--atbl-[\w-]+)\s*(,)?/g))
    assert(
      match[1]!.startsWith('--atbl-input-') ||
        definitions.has(match[1]) ||
        match[2],
      `${files[index]}: unresolved token ${match[1]}`
    );
  if (
    files[index]!.startsWith('packages/data-app-react/src/ui/') ||
    files[index]!.startsWith('packages/data-app-visualization/src/')
  )
    assert(
      !/box-shadow:[^;]*rgb\(/.test(source),
      `${files[index]}: hardcoded shadow color`
    );
}
for (const [name, hook] of Object.entries(dataAppStyleClasses)) {
  const component = `${hook.component?.split('.')[0]}.tsx`;
  const react = Bun.file(`packages/data-app-react/src/ui/${component}`);
  const source = await (
    hook.kind !== 'root'
      ? Bun.file('packages/data-app-visualization/src/base.css')
      : (await react.exists())
        ? react
        : Bun.file(`packages/data-app-visualization/src/${component}`)
  ).text();
  assert(
    new RegExp(String.raw`(?<![\w-])${name}(?![\w-])`).test(source),
    `Missing public style hook ${name}`
  );
}
for (const name of dataAppStyleTokens) {
  assert(!name.startsWith('--atbl-input-'), `Private token exposed: ${name}`);
  assert(
    new RegExp(`${name}\\s*:`).test(styles) ||
      new RegExp(`var\\(\\s*${name}\\s*[,)]`).test(styles),
    `Unused public token ${name}`
  );
}
const controls =
  /<(button|summary|AriaButton|ListBoxItem|DateSegment|CalendarCell|AriaTab|AriaTabPanel)\b([^>]*?)>/g;
for await (const path of new Glob(
  `{packages/data-app-react/src/{ui,annotations},packages/data-app-visualization/src}/*.tsx`
).scan('.')) {
  const source = await Bun.file(path).text();
  for (const [, tag, attributes] of source.matchAll(controls)) {
    assert(
      attributes?.includes('data-atbl-focus'),
      `${path}: ${tag} lacks a focus hook`
    );
    assert(
      tag === 'AriaTabPanel' || attributes?.includes('data-atbl-control'),
      `${path}: ${tag} lacks a cursor hook`
    );
  }
}
