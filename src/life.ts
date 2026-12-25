import { integer, localDate } from './project.ts';

type Entity = { id: string; label: string };
type Dated = { responsibility: string; date: string; revision: number; evidence: string };
export type Movement = Entity & Dated & { kind: 'movement'; resource: string; delta: number };
export type Handoff = Entity & Dated & {
  kind: 'handoff'; time: string; collector: string;
  response?: { collector: string; revision: number; decision: 'accept' | 'decline'; evidence: string };
};
export type Deadline = Entity & Dated & { kind: 'deadline'; completedBy?: string };
export type Event = Movement | Handoff | Deadline;
export type Resource = Entity & {
  kind: 'resource'; owner: string; unit: string; opening: number; floor: number; evidence: string;
};
export type Evidence = Entity & {
  completion?: { event: string; revision: number };
  kind: 'evidence'; checked: string | null; validThrough: string; basis: 'observed' | 'planned';
};
export type Responsibility = Entity & {
  kind: 'responsibility'; arrangement: string; coordinator: string; beneficiary: string;
};
export type Node = Event | Evidence | Resource | Responsibility | (Entity & (
  { kind: 'person' } |
  { kind: 'relationship'; from: string; to: string } |
  { kind: 'arrangement'; domain: string }
));
export type Life = { owner: string; nodes: Node[] };
export type Link = { from: string; role: string; to: string };

function text(value: string) {
  if (typeof value !== 'string' || !value.trim() || !value.isWellFormed() || /[\x00-\x1f]/.test(value)) {
    throw Error('Invalid graph text');
  }
}

function revision(value: number) {
  if (integer(value) < 1) throw Error('Invalid event revision');
}

// Foreign keys are authoritative. Rebuild the traversal index from the validated snapshot.
export function graph(life: Life) {
  const nodes = new Map<string, Node>();
  const edges: Link[] = [];
  const events: Event[] = [];
  const resources: Resource[] = [];
  for (const node of life.nodes) {
    text(node.id);
    text(node.label);
    if (nodes.has(node.id)) throw Error('Duplicate identity');
    nodes.set(node.id, node);
  }
  function get<K extends Node['kind']>(id: string, kind: K) {
    const node = nodes.get(id);
    if (!node || node.kind !== kind) throw Error('Missing or incompatible ' + kind);
    return node as Extract<Node, { kind: K }>;
  }
  get(life.owner, 'person');
  for (const node of nodes.values()) {
    function link(role: string, to: string, kind: Node['kind']) {
      get(to, kind);
      edges.push({ from: node.id, role, to });
    }
    switch (node.kind) {
      case 'person': break;
      case 'relationship':
        if (node.from === node.to) throw Error('Invalid relationship');
        link('from', node.from, 'person');
        link('to', node.to, 'person');
        break;
      case 'arrangement': text(node.domain); break;
      case 'responsibility':
        link('part of', node.arrangement, 'arrangement');
        link('coordinated by', node.coordinator, 'person');
        link('benefits', node.beneficiary, 'person');
        break;
      case 'resource':
        text(node.unit);
        integer(node.opening);
        integer(node.floor);
        link('owned by', node.owner, 'person');
        link('opening evidence', node.evidence, 'evidence');
        resources.push(node);
        break;
      case 'evidence':
        if (node.completion) {
          revision(node.completion.revision);
          link('confirms completion of', node.completion.event, 'deadline');
        }
        localDate(node.validThrough);
        if (node.checked !== null && localDate(node.checked) > node.validThrough) throw Error('Invalid evidence dates');
        if (!['observed', 'planned'].includes(node.basis)) throw Error('Invalid evidence basis');
        break;
      case 'movement': case 'deadline': case 'handoff':
        localDate(node.date);
        revision(node.revision);
        link('fulfils', node.responsibility, 'responsibility');
        link('based on', node.evidence, 'evidence');
        if (node.kind === 'movement') {
          if (!integer(node.delta)) throw Error('Empty movement');
          link('changes', node.resource, 'resource');
        } else if (node.kind === 'deadline') {
          if (node.completedBy !== undefined) link('completion evidence', node.completedBy, 'evidence');
        } else {
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(node.time)) throw Error('Invalid handoff time');
          link('proposed collector', node.collector, 'person');
          if (node.response !== undefined) {
            const r = node.response;
            revision(r.revision);
            if (r.revision > node.revision || !['accept', 'decline'].includes(r.decision)) throw Error('Invalid response');
            link('response from', r.collector, 'person');
            link('response evidence', r.evidence, 'evidence');
          }
        }
        events.push(node);
        break;
      default: throw Error('Unsupported graph node');
    }
  }
  if (!events.length) throw Error('No commitments to check');
  function neighbours(id: string) {
    if (!nodes.has(id)) throw Error('Unknown node');
    return edges.filter(edge => edge.from === id || edge.to === id);
  }
  function path(from: string, to: string, routeType: 'dependency' | 'all' = 'dependency') {
    if (!nodes.has(from) || !nodes.has(to)) throw Error('Unknown node');
    const seen = new Set([from]);
    const queue = [[from]];
    for (const route of queue) {
      const last = route[route.length - 1];
      if (last === to) return route;
      for (const link of neighbours(last)) {
        const next = last === link.from ? link.to : link.from;
        // Sharing a source or coordinator alone does not imply a resource dependency.
        if (seen.has(next)) continue;
        if (routeType === 'dependency' && !['part of', 'fulfils', 'changes'].includes(link.role)) continue;
        seen.add(next);
        queue.push([...route, next]);
      }
    }
    return [];
  }
  return { nodes, get, events, resources, neighbours, path };
}
