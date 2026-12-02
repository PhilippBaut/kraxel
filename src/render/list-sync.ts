// Hält eine Bilderliste so lang wie ihre Quelle, ohne pro Bild etwas anzulegen: sie wächst nur, wenn die Quelle länger wurde.

/** Hängt neue Einträge `make(i)` an, bis `list` `count` lang ist; `drop` räumt überzählige am Ende ab. Gibt zurück, ob sich etwas änderte. */
export function syncLength<T>(list: T[], count: number, make: (index: number) => T, drop?: (item: T) => void): boolean {
  if (list.length === count) return false;
  while (list.length < count) list.push(make(list.length));
  while (list.length > count) {
    const item = list.pop() as T;
    drop?.(item);
  }
  return true;
}
