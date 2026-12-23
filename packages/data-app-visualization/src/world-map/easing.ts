export function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/** How far a value moves towards its target after `elapsed`, whatever the frame rate. */
export function ease(elapsed: number, durationMs: number): number {
  return 1 - Math.exp(-elapsed / durationMs);
}
