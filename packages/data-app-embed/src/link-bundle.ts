import { parseRuntimeReference } from '@altertable/data-app/internal';

/**
 * Adds the runtime a bundle needs, making it self-contained. Returns bundles
 * that are already self-contained unchanged. Rejects if the runtime fails its
 * integrity check or cannot be fetched.
 */
export async function linkDataAppBundle({
  javascript,
  runtimeBaseUrl,
  signal,
}: {
  javascript: string;
  /** URL ending in `/` where runtime files are served. */
  runtimeBaseUrl: string;
  signal?: AbortSignal;
}): Promise<string> {
  const runtime = parseRuntimeReference(javascript);
  if (!runtime) return javascript;
  // Integrity also rejects error responses.
  const response = await fetch(runtimeBaseUrl + runtime.file, {
    integrity: runtime.integrity,
    signal,
  });

  return `${await response.text()}\n${javascript}`;
}
