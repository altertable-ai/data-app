import { assertAuthoring } from '@altertable/data-app/internal';

// Ownership follows the source object supplied by content or exports.
const owners = new WeakMap<object, object>();

export function ownedSource<Source extends object>(
  owner: object,
  source: Source
): Source {
  const displayed = { ...source };
  owners.set(displayed, owner);
  // A scope label travels alone, such as in `<DataValue scope={result.scope} />`.
  if ('scope' in source && source.scope instanceof Object)
    owners.set(source.scope, owner);
  return displayed;
}

export function sourceOwner(source: object): object | undefined {
  return owners.get(source);
}

export function assertSourceOwner(owner: object, source: object): void {
  assertAuthoring(
    owners.get(source) === owner,
    'A binding requires the displayed source from its own view.'
  );
}
