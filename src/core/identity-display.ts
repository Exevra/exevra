/** Format an identity for humans without changing its stored or compared value. */
export const formatIdentityName = (identity: string, suite: string): string => {
  const separator = identity.indexOf("\u001f");
  if (separator < 0) return JSON.stringify(identity);
  const className = identity.slice(0, separator);
  const name = identity.slice(separator + 1);
  let displayedName = JSON.stringify(name);
  // Open Test Reporting stores its hierarchy as a JSON array. Only unpack an
  // exact canonical string array; otherwise retain the original test name.
  try {
    const parsed: unknown = JSON.parse(name);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string") && JSON.stringify(parsed) === name)
      displayedName = `[${parsed.map((item) => JSON.stringify(item)).join(", ")}]`;
  } catch {
    // Most JUnit test names are not JSON.
  }
  return className === suite ? displayedName : `${JSON.stringify(className)} :: ${displayedName}`;
};
