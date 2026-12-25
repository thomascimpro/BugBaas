/** Same answer for the same seed, so both players of a duel get the same game. */
export function seededNumber(seed: string, index: number): number {
  const text = `${seed}:${index}`;
  let hash = 2166136261;
  for (let position = 0; position < text.length; position += 1) {
    hash ^= text.charCodeAt(position);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}
