export interface ChangedField {
  key: string;
  before: unknown;
  after: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function flatten(value: unknown, prefix: string, into: Map<string, unknown>): void {
  if (!isRecord(value)) return;
  for (const [key, nested] of Object.entries(value)) {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (isRecord(nested)) flatten(nested, path, into);
    else into.set(path, nested);
  }
}

/** The pay keys the API blanks for readers without payroll access. */
export function isPayKey(key: string): boolean {
  return /cents$/i.test(key);
}

/**
 * Fields whose value differs between the two snapshots, nested objects as dotted keys. When
 * `payHidden`, pay fields are kept even if both sides read null: the API blanked them, so
 * "equal" would hide a real change.
 */
export function changedFields(before: unknown, after: unknown, payHidden = false): ChangedField[] {
  const left = new Map<string, unknown>();
  const right = new Map<string, unknown>();
  flatten(before, '', left);
  flatten(after, '', right);
  const keys = [...new Set([...left.keys(), ...right.keys()])];
  const fields: ChangedField[] = [];
  for (const key of keys) {
    const was = left.get(key);
    const now = right.get(key);
    const hidden = payHidden && isPayKey(key);
    if (hidden || JSON.stringify(was) !== JSON.stringify(now)) {
      fields.push({ key, before: was, after: now });
    }
  }
  return fields;
}
