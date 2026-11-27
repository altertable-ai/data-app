/** The runtime script a bundle needs, recorded in its first line. */
type DataAppRuntimeReference = { file: string; integrity: string };

const PREFIX = '/*! @altertable/data-app-runtime ';
const REFERENCE =
  /^(data-app-runtime\.[0-9A-Za-z.-]+\.js) (sha384-[A-Za-z0-9+/]{64}) \*\/$/;

export function formatRuntimeReference({
  file,
  integrity,
}: DataAppRuntimeReference) {
  return `${PREFIX}${file} ${integrity} */\n`;
}

/** Returns `undefined` for self-contained bundles. */
export function parseRuntimeReference(
  javascript: string
): DataAppRuntimeReference | undefined {
  if (!javascript.startsWith(PREFIX)) return undefined;
  const line = javascript.slice(PREFIX.length, javascript.indexOf('\n'));
  const [, file, integrity] = REFERENCE.exec(line) ?? [];
  if (!file || !integrity)
    throw new Error('Invalid data app runtime reference.');

  return { file, integrity };
}
