/** Drops empty optional strings and trims the rest, so a stored row holds only what the visitor gave. */
export function compact<T extends Record<string, unknown>>(value: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    out[key] = typeof v === "string" ? v.trim() : v;
  }
  return out as T;
}
