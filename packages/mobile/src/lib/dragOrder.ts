export function dropTarget(keys: string[], centers: Map<string, number>, source: string, distance: number) {
  const start = centers.get(source);
  if (start === undefined || !keys.includes(source)) return;
  let nearest = source;
  let gap = Math.abs(distance);
  for (const key of keys) {
    const center = centers.get(key);
    if (center === undefined) return;
    const delta = Math.abs(center - start - distance);
    if (delta < gap) {
      nearest = key;
      gap = delta;
    }
  }
  return nearest;
}
