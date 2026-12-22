import { resolve } from 'node:path';

import { toJsonSchema } from '@valibot/to-json-schema';

/** The version that MCP and the Claude API expect. */
const $schema = 'https://json-schema.org/draft/2020-12/schema';

type JsonSchemaInput = Parameters<typeof toJsonSchema>[0];

type Visualization = {
  type: string;
  description: string;
  schema: () => JsonSchemaInput;
};

/** Writes a JSON Schema per visualization type, and an index that refers to them,
 * for agents and other languages. Fields take their descriptions from their comments.
 * Checks across fields, such as unique series IDs, and against columns stay in
 * the parsers. */
export async function writeVisualizationSchemas(
  directory: string,
  outdir: string
) {
  Bun.plugin({
    name: 'describe-spec-fields',
    setup(builder) {
      builder.onLoad(
        { filter: /data-app-visualization\/src\/spec\.ts$/ },
        async ({ path }) => ({
          loader: 'ts',
          contents: describeFields(await Bun.file(path).text()),
        })
      );
    },
  });
  const { visualizations } = (await import(
    resolve(directory, 'src/spec.ts')
  )) as { visualizations: Visualization[] };

  const files = {
    // Refs resolve against the address that the index is served from.
    'index.schema.json': {
      $schema,
      description:
        'A visualization of a query result. Pick the type that fits, then read its schema.',
      oneOf: visualizations.map(({ type, description }) => ({
        $ref: `${type}.schema.json`,
        description,
      })),
    },
    ...Object.fromEntries(
      visualizations.map(({ type, description, schema }) => [
        `${type}.schema.json`,
        { $schema, description, ...convert(schema()) },
      ])
    ),
  };
  await Promise.all(
    Object.entries(files).map(([name, content]) =>
      Bun.write(resolve(outdir, name), JSON.stringify(content))
    )
  );
}

function convert(schema: JsonSchemaInput) {
  // Every definition is written out, so agents need one read and no refs.
  const {
    $schema: _,
    $defs: __,
    ...definition
  } = toJsonSchema(schema, {
    target: 'draft-2020-12',
    // JSON numbers are finite, and JSON Schema cannot run the other two.
    ignoreActions: ['finite', 'check', 'raw_check'],
    overrideSchema({ valibotSchema, jsonSchema }) {
      // Columns are the only custom schemas.
      if (valibotSchema.type === 'custom') {
        return { type: 'string', minLength: 1 };
      }
      // Lazy schemas choose by shape. The converter would keep one option.
      if ('options' in valibotSchema && valibotSchema.type === 'lazy') {
        const options = valibotSchema.options as JsonSchemaInput[];
        return {
          oneOf: options.map(convert).flatMap(option => option.oneOf ?? option),
        };
      }
      // A nonempty array, whose item would otherwise appear twice.
      if (valibotSchema.type === 'tuple_with_rest') {
        return { type: 'array', items: jsonSchema.items, minItems: 1 };
      }
      return undefined;
    },
  });
  return definition;
}

/** Turns the comment above each `prop()` or `optional()` field into a Valibot
 * description, and exports the definitions, which the package keeps private. */
function describeFields(source: string) {
  const fields = source.replace(
    /\/\*\*((?:(?!\*\/)[^])*)\*\/\s*(\w+): (prop|optional)\(/g,
    (_, comment: string, field: string, declare: string) => {
      const text = comment.replace(/\s*\n\s*\* ?/g, ' ').trim();
      return `${field}: described(${JSON.stringify(text)}, ${declare})(`;
    }
  );
  return `${fields}
export { visualizations };

function described(text, declare) {
  return schema => {
    const column = v.getDescription(schema);
    return declare(
      v.pipe(schema, v.description(column ? text + ' ' + column : text))
    );
  };
}`;
}
