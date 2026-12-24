type Resource = { opening: number; floor: number; unit: string; owner: string };
type Occurrence = { id: string; resource: string; date: string; delta: number };

export function integer(value: number) {
  if (!Number.isSafeInteger(value)) throw new Error('Expected a safe integer');
  return value;
}

export function localDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
      || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new Error('Invalid calendar date');
  }
  return date;
}

export function project(
  resources: Readonly<Record<string, Resource>>,
  entries: readonly Occurrence[],
  changes: Readonly<Record<string, string>> = {}
) {
  const closing = Object.fromEntries(Object.entries(resources).map(([id, r]) => {
    integer(r.floor);
    return [id, integer(r.opening)];
  }));
  const ids = new Set<string>();
  const ordered = entries.map(e => {
    if (!e.id || ids.has(e.id)) throw new Error('Missing or duplicate occurrence');
    if (!Object.hasOwn(resources, e.resource)) throw new Error('Unknown resource');
    ids.add(e.id);
    integer(e.delta);
    localDate(e.date);
    return { ...e, date: Object.hasOwn(changes, e.id) ? localDate(changes[e.id]) : e.date };
  });
  if (Object.keys(changes).some(id => !ids.has(id))) throw new Error('Unknown occurrence');

  // At day resolution, assume funds can leave before any same-day income clears.
  ordered.sort((a, b) => a.date.localeCompare(b.date) || a.delta - b.delta || a.id.localeCompare(b.id));
  const timeline = ordered.map(e => {
    const balance = integer(closing[e.resource] + e.delta);
    closing[e.resource] = balance;
    return { ...e, balance, margin: integer(balance - resources[e.resource].floor) };
  });
  return { closing, timeline };
}
