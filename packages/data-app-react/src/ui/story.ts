import { assertAuthoring } from '@altertable/data-app/internal';
import { type ReactNode } from 'react';

import { type DataContext } from './data-context.ts';
import { type MetricDefinition } from './metric.ts';
import { type StoryStep } from './PresentStory.tsx';
import { type WidgetEvidence } from './WidgetEvidence.ts';

/** One consequential, inspectable finding from the displayed result. */
export type StoryFinding = {
  id: string;
  headline: string;
  context?: string;
  visual: ReactNode;
  visualKind?: 'metric' | 'chart';
  evidence: WidgetEvidence | MetricDefinition;
};

/** Check a story's IDs, including findings that currently present nothing. */
export function assertFindingIds(findings: readonly { id: string }[]) {
  const ids = new Set<string>();
  for (const { id } of findings) {
    assertAuthoring(
      !!id.trim() && !ids.has(id),
      `Story finding IDs must be nonempty and unique: ${id}.`
    );
    ids.add(id);
  }
}

/** Validate the authored findings before handing them to the presentation UI. */
export function storySteps(
  findings: readonly StoryFinding[],
  context: DataContext
): StoryStep[] {
  assertFindingIds(findings);
  const knownQueries =
    context.queryNames && new Set(Object.values(context.queryNames));

  return findings.map(finding => {
    assertAuthoring(
      !!finding.headline.trim(),
      `Story finding ${finding.id} needs a headline.`
    );
    const evidence =
      'evidence' in finding.evidence
        ? finding.evidence.evidence
        : finding.evidence;
    assertAuthoring(
      !!evidence.glossaryIds?.length || !!evidence.queryNames?.length,
      `Story finding ${finding.id} needs source evidence.`
    );
    for (const id of evidence.glossaryIds ?? [])
      assertAuthoring(context.glossary[id], `Unknown glossary entry: ${id}.`);
    for (const name of evidence.queryNames ?? [])
      assertAuthoring(
        !knownQueries || knownQueries.has(name),
        `Unknown query name: ${name}.`
      );

    return {
      id: finding.id,
      headline: finding.headline,
      context: finding.context,
      visual: finding.visual,
      visualKind: finding.visualKind,
      glossaryIds: evidence.glossaryIds,
      queryNames: evidence.queryNames,
    };
  });
}
