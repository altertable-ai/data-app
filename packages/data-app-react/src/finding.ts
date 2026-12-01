import type { DisplayedSnapshot } from '@altertable/data-app/internal';

import {
  RegisteredBinding,
  type ExportDataset,
  type Metric,
} from './bindings.ts';
import type { StoryFinding } from './ui/story.ts';

export type FindingDefinition<Data, Input> = {
  /** Unique within the story; links to the finding use it. */
  id: string;
  /** A metric or dataset from the same view. */
  evidence: Metric<Data, Input> | ExportDataset<Data, Input>;
  /** Present the view's displayed result, or return null when it doesn't support the finding. */
  present: (
    snapshot: DisplayedSnapshot<Data, Input>
  ) => Omit<StoryFinding, 'id' | 'evidence'> | null;
};

/** A story finding bound to the view whose displayed result it presents. */
export class Finding<Data, Input> extends RegisteredBinding {
  readonly id: string;
  // Declaration files erase private fields, so a public one must carry the view's types.
  readonly present: (
    snapshot: DisplayedSnapshot<Data, Input>
  ) => StoryFinding | null;
  constructor(definition: FindingDefinition<Data, Input>, owner: object) {
    const { id, present } = definition;
    const evidence = RegisteredBinding.evidence(definition.evidence, owner);
    super(owner);
    this.id = id;
    this.present = snapshot => {
      this.assertSource(snapshot);
      const content = present(snapshot);
      return content && { ...content, id, evidence };
    };
  }
}
