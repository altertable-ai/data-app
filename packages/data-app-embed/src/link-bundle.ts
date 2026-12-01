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
  const response = await fetch(runtimeBaseUrl + runtime.file, {
    integrity: runtime.integrity,
    signal,
  });

  if (!response.ok)
    throw new Error(
      `Failed to fetch data app runtime: HTTP ${response.status}.`
    );

  // Bun does not enforce fetch's integrity option. Verify the received bytes in
  // every runtime before returning executable source.
  const bytes = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-384', bytes));
  const integrity = `sha384-${btoa(String.fromCharCode(...digest))}`;
  if (integrity !== runtime.integrity)
    throw new Error(
      `Data app runtime integrity check failed: ${runtime.file}.`
    );

  return `${new TextDecoder().decode(bytes)}\n${javascript}`;
}
