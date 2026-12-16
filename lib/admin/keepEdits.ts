/** For a form that reloads its store: a field the admin has edited keeps what they typed. */
export function keepEdit<T>(current: T, loaded: T, next: T): T {
  return current === loaded ? next : current;
}

/** keepEdit for each social link. A missing key and "" both mean "no link". */
export function keepLinkEdits(
  current: Record<string, string>,
  loaded: Record<string, string>,
  next: Record<string, string>
): Record<string, string> {
  const result = { ...next };
  for (const key of new Set([...Object.keys(current), ...Object.keys(loaded)])) {
    const value = current[key] ?? "";
    if (value !== (loaded[key] ?? "")) result[key] = value;
  }
  return result;
}
