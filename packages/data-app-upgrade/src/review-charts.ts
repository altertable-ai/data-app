import ts from 'typescript';

const rowMigrations = new Map([
  [
    'Breakdown',
    'Replace Breakdown items with rows, id, label and value. Supply ariaLabel and keep total.',
  ],
  ['ScatterChart', 'Replace ScatterChart items with rows, id, label, x and y.'],
  ['PieChart', 'Replace PieChart items with rows, id, label and value.'],
]);
const undrawnParts = new Set([
  'Scatter',
  'ZAxis',
  'ReferenceArea',
  'ReferenceDot',
  'Cell',
  'Label',
  'LabelList',
  'ErrorBar',
  'Dot',
  'Brush',
  'CartesianGrid',
]);
const seriesProps = ['label', 'shape', 'dot', 'activeDot', 'activeBar'];
const ignoredProps = new Map<string, string[]>([
  ['ComposedChart', ['layout']],
  ['YAxis', ['domain', 'ticks', 'width', 'type', 'dataKey']],
  ['Line', seriesProps],
  ['Area', seriesProps],
  ['Bar', seriesProps],
]);

// Inspect tags and props together. Common props such as items and formatValue
// still work on other components, and many ComposedChart parts still draw.
export function reviewCharts(source: string): string | undefined {
  if (!/Chart|Breakdown|recharts/.test(source)) return;
  const file = ts.createSourceFile('app.tsx', source, ts.ScriptTarget.Latest);
  const messages = new Set<string>();
  const otherImports = new Set<string>();
  const aliases = new Map<string, string>();
  const namespaces = new Map<string, string>();
  const moved =
    'Import Breakdown and BreakdownProps from @altertable/data-app-react/ui.';
  for (const statement of file.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier)
    )
      continue;
    const moduleName = statement.moduleSpecifier.text;
    if (moduleName === 'recharts' || moduleName.startsWith('recharts/'))
      messages.add(
        'The SDK no longer installs Recharts. Replace Recharts children with SDK charts or drawing primitives.'
      );
    const root = moduleName === '@altertable/data-app-react';
    const bindings = statement.importClause?.namedBindings;
    if (!root && moduleName !== '@altertable/data-app-react/ui') {
      if (statement.importClause?.name)
        otherImports.add(statement.importClause.name.text);
      if (bindings && ts.isNamespaceImport(bindings))
        otherImports.add(bindings.name.text);
      else if (bindings)
        for (const item of bindings.elements) otherImports.add(item.name.text);
      continue;
    }
    if (!bindings) continue;
    if (ts.isNamespaceImport(bindings)) {
      namespaces.set(bindings.name.text, moduleName);
      continue;
    }
    for (const item of bindings.elements) {
      const name = (item.propertyName ?? item.name).text;
      aliases.set(item.name.text, name);
      if (root && (name === 'Breakdown' || name === 'BreakdownProps'))
        messages.add(moved);
      if (['BreakdownItem', 'PieChartItem', 'ScatterChartItem'].includes(name))
        messages.add(
          'Replace removed chart item types with your own row types and pass field accessors.'
        );
    }
  }

  function visit(node: ts.Node): void {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const [local = '', member, part] = node.tagName.getText(file).split('.');
      if (otherImports.has(local)) return ts.forEachChild(node, visit);
      const namespace = namespaces.get(local);
      const name = namespace ? member : (aliases.get(local) ?? local);
      if (!name) return;
      if (namespace === '@altertable/data-app-react' && name === 'Breakdown')
        messages.add(moved);
      const props = new Set(
        node.attributes.properties
          .filter(ts.isJsxAttribute)
          .map(prop => prop.name.getText(file))
      );
      const rows = rowMigrations.get(name);
      if (rows && props.has('items')) messages.add(rows);
      if (
        [
          'Breakdown',
          'PieChart',
          'FunnelChart',
          'RetentionChart',
          'JourneyChart',
        ].includes(name) &&
        props.has('formatValue')
      )
        messages.add(
          'Rename formatValue to valueFormat and check that formatter functions return strings.'
        );
      if (
        name === 'ScatterChart' &&
        (props.has('formatX') || props.has('formatY'))
      )
        messages.add(
          'Rename ScatterChart formatX and formatY to xFormat and yFormat.'
        );
      if (name === 'ComposedChart') {
        const component = (namespace ? part : member) ?? name;
        if (
          component === 'ReferenceLine' &&
          (!props.has('y') || props.has('x'))
        )
          messages.add(
            'ComposedChart.ReferenceLine draws only horizontal lines with a numeric y. Review other reference marks.'
          );
        if (
          undrawnParts.has(component) ||
          ((component === 'Tooltip' || component === 'Legend') &&
            props.size > 0) ||
          ignoredProps.get(component)?.some(prop => props.has(prop))
        )
          messages.add(
            'Review unsupported ComposedChart parts and ignored props. Use Chart for series, RankedList for horizontal rankings and ScatterChart for points.'
          );
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return messages.size ? [...messages].join(' ') : undefined;
}
