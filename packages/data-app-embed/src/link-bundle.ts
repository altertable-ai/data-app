/**
 * Adds the shared runtime to a bundle that needs it, making it self-contained.
 * Rejects if the runtime cannot be fetched.
 */
export async function linkDataAppBundle({
  javascript,
  runtimeUrl,
  signal,
}: {
  javascript: string;
  /** URL of the runtime script for the version the bundle was built with. */
  runtimeUrl: string;
  signal?: AbortSignal;
}): Promise<string> {
  const response = await fetch(runtimeUrl, { signal });
  if (!response.ok)
    throw new Error(
      `Failed to fetch the data app runtime from ${runtimeUrl} (HTTP ${response.status}).`
    );

  return `${await response.text()}\n${javascript}`;
}
