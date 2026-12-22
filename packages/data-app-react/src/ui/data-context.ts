import { defineQueryNames } from '@altertable/data-app/contract';
import { type MetricFormat } from '@altertable/data-app/format';
import { assertAuthoring } from '@altertable/data-app/internal';
import { type ReactNode } from 'react';

import { type DataIdentifierDefinition } from './data-identifiers.tsx';
import { type MetricDefinition } from './metric.ts';
import { type WidgetEvidence } from './WidgetEvidence.ts';

export type GlossaryEntry = {
  term: string;
  definition: ReactNode;
  queryNames?: string[];
};

export type DataContext = {
  description: ReactNode;
  glossary: Record<string, GlossaryEntry>;
  identifiers?: Readonly<Record<string, DataIdentifierDefinition>>;
  queryNames?: Readonly<Record<string, string>>;
};

type MetricDeclaration = {
  id: string;
  glossaryId: string;
  label?: string;
  format: MetricFormat;
  favorableDirection?: 'up' | 'down';
  queryNames?: readonly string[];
};
export type EvidenceDeclaration = { id: string } & (
  | {
      glossaryIds: readonly [string, ...string[]];
      queryNames?: readonly string[];
    }
  | {
      queryNames: readonly [string, ...string[]];
      glossaryIds?: readonly string[];
    }
);
export type AuthoringDataContext = DataContext & {
  metric(definition: MetricDeclaration): MetricDefinition;
  evidence(definition: EvidenceDeclaration): WidgetEvidence;
};

/** Bind glossary query references and card evidence to the same registry. */
export function createDataContext<const Names extends Record<string, string>>(
  queryNames: Names
) {
  defineQueryNames(queryNames);

  function bindDataContext<
    const Context extends Omit<DataContext, 'glossary'> & {
      glossary: Record<
        string,
        Omit<GlossaryEntry, 'queryNames'> & {
          queryNames?: Names[keyof Names][];
        }
      >;
    },
  >(context: Context) {
    const known = new Set(Object.values(queryNames));
    for (const [id, entry] of Object.entries(context.glossary)) {
      for (const query of entry.queryNames ?? []) {
        assertAuthoring(
          known.has(query),
          `Unknown query ${query} for glossary entry ${id}.`
        );
      }
    }
    type GlossaryId = keyof Context['glossary'] & string;
    type QueryName = Names[keyof Names];

    function evidence(
      input: { id: string } & (
        | {
            glossaryIds: readonly [GlossaryId, ...GlossaryId[]];
            queryNames?: readonly QueryName[];
          }
        | {
            queryNames: readonly [QueryName, ...QueryName[]];
            glossaryIds?: readonly GlossaryId[];
          }
      )
    ): WidgetEvidence {
      assertAuthoring(!!input.id.trim(), 'Evidence needs a nonempty ID.');
      const { id, glossaryIds = [], queryNames = [] } = input;
      for (const glossaryId of glossaryIds)
        assertAuthoring(
          context.glossary[glossaryId],
          `Unknown glossary entry: ${glossaryId}.`
        );
      for (const name of queryNames)
        assertAuthoring(known.has(name), `Unknown query name: ${name}.`);

      const [glossaryId, ...otherGlossaryIds] = glossaryIds;
      const [queryName, ...otherQueryNames] = queryNames;
      if (glossaryId !== undefined)
        return {
          id,
          glossaryIds: [glossaryId, ...otherGlossaryIds],
          queryNames: [...queryNames],
        };
      // The input type requires one; untyped callers can still omit both.
      assertAuthoring(
        queryName !== undefined,
        `Evidence ${id} needs a glossary entry or query name.`
      );
      // An explicit empty list says no glossary term applies; omitting it lists them all.
      return {
        id,
        glossaryIds: input.glossaryIds && [],
        queryNames: [queryName, ...otherQueryNames],
      };
    }

    function metric(definition: {
      id: string;
      glossaryId: keyof Context['glossary'] & string;
      label?: string;
      format: MetricFormat;
      favorableDirection?: 'up' | 'down';
      queryNames?: readonly Names[keyof Names][];
    }): MetricDefinition {
      const entry = context.glossary[definition.glossaryId];
      const references = evidence({
        id: definition.id,
        glossaryIds: [definition.glossaryId],
        queryNames: definition.queryNames ?? entry?.queryNames,
      });
      assertAuthoring(
        entry,
        `Unknown glossary entry: ${definition.glossaryId}.`
      );

      return {
        id: definition.id,
        label: definition.label ?? entry.term,
        format: definition.format,
        favorableDirection: definition.favorableDirection,
        evidence: references,
      };
    }

    return { ...context, queryNames, evidence, metric };
  }

  return bindDataContext;
}
