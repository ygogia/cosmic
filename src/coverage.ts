type Pickup = { id: string; revision: number; collector: string };
type Response = Pickup & { decision: 'accept' | 'decline' };

// The coordinator remains responsible until there is a matching acceptance.
export function covered(pickup: Pickup, latest?: Response) {
  return latest?.decision === 'accept' && latest.id === pickup.id
    && latest.revision === pickup.revision && latest.collector === pickup.collector;
}
