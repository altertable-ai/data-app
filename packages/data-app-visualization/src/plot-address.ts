/** An address a mark may open, or undefined for one that could run code. */
export function linkAddress(value: unknown) {
  return allowed(value, /^(?:https?:\/\/|\/(?!\/)|#|\?)/i);
}

/** An address an image may load from. */
export function imageAddress(value: unknown) {
  return allowed(
    value,
    /^(?:https:\/\/|data:image\/(?:png|jpeg|gif|webp|svg\+xml)[;,])/i
  );
}

function allowed(value: unknown, pattern: RegExp) {
  return typeof value === 'string' && pattern.test(value) ? value : undefined;
}
