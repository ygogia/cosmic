import type { Note } from './markdown.ts';

const targets = new Map<string,string[]>();
for (const [types, keys] of Object.entries({
  person: 'participants subject recipient observer owner from_person to_person holder person potential_participant coordinator beneficiary respondent collector',
  definition: 'concept', 'memory reflection goal_review': 'informed_by',
  goal: 'preparation goal first_goal second_goal', arrangement: 'arrangement',
  activity: 'options activity', responsibility: 'responsibility', resource: 'resource',
  evidence: 'evidence prior_response', possession: 'possible_item', environment: 'possible_setting',
  aspiration: 'supports aspiration', 'arrangement activity': 'possible_means', decision: 'latest_decision',
  value: 'guided_by', movement: 'income_event expense_event', reflection: 'account',
  goal_review: 'previous_review', capability: 'draws_on related_skill', boundary: 'protected_by limit',
  community: 'community', habit: 'affected_habit', need: 'protects',
  life_transition: 'related_transition begins_with ends_with', 'movement aspiration': 'target',
  'scenario aspiration': 'basis_note', handoff: 'event', shared_plan: 'supersedes plan_version care_plan',
  response: 'source_response', option: 'alternatives', milestone: 'earlier_milestone'
})) for (const key of keys.split(' ')) targets.set(key, types.split(' '));

export type Edge = Readonly<{ from: string; role: string; to: string }>;
const canonical = (name: string) => name.normalize('NFC').toLowerCase();

export function rebuild(input: readonly Note[]) {
  if (!input.length) throw Error('Empty workspace');
  const all = Object.freeze([...input].sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const byId = new Map(all.map(n => [n.id,n]));
  const byTitle = new Map(all.map(n => [canonical(n.title),n]));
  if (byId.size !== all.length || byTitle.size !== all.length) throw Error('Ambiguous identity');
  const links = new Map<string,Edge[]>();
  function get(id: string, kind?: string) {
    const note = byId.get(id);
    if (!note || (kind && kind !== note.kind)) throw Error('Unknown or incompatible node');
    return note;
  }
  function ref(n: Note, role: string) {
    const edge = links.get(n.id)?.find(e => e.from === n.id && e.role === role);
    if (!edge) throw Error('Required link missing');
    return get(edge.to);
  }
  for (const n of all) links.set(n.id, []);
  for (const n of all) {
    for (const [role, value] of Object.entries(n.fields)) {
      const kinds = targets.get(role);
      if (!kinds) continue;
      const seen = new Set<string>();
      for (const text of Array.isArray(value) ? value : [value]) {
        const match = /^\[\[([^\[\]|#]+)\]\]$/.exec(String(text));
        const target = match && byTitle.get(canonical(match[1]));
        if (!target || !kinds.includes(target.kind) || seen.has(target.id) || target.id === n.id)
          throw Error('Missing, repeated or incompatible reference: ' + role);
        if (role === 'concept') {
          const kind = ['movement','handoff','deadline'].includes(n.kind) ? 'event' : n.kind;
          if (target.id !== 'concept.' + kind) throw Error('Wrong concept');
        }
        seen.add(target.id);
        const edge = Object.freeze({ from: n.id, role, to: target.id });
        links.get(n.id)!.push(edge);
        links.get(target.id)!.push(edge);
      }
    }
  }
  function check(ok: boolean) { if (!ok) throw Error('Inconsistent scope or history'); }
  const plans = new Set<string>();
  for (const n of all) {
    const f = n.fields;
    const sameOwner = (other: Note) => ref(other,'owner').id === ref(n,'owner').id;
    if (n.kind === 'relationship') check(ref(n,'from_person') !== ref(n,'to_person'));
    if (n.kind === 'goal') {
      const aspiration = ref(n,'supports');
      check(sameOwner(aspiration) && aspiration.fields.expressed_on <= f.chosen_on);
      if (f.latest_decision) {
        const d = ref(n,'latest_decision');
        check(ref(d,'goal') === n && d.fields.to_revision === f.revision && d.fields.to_status === f.status);
      }
    }
    if (n.kind === 'decision') {
      const g = ref(n,'goal');
      check(sameOwner(g) && Number(f.from_revision)+1 === f.to_revision &&
        f.to_revision <= Number(g.fields.revision) && f.decided_on >= g.fields.chosen_on);
    }
    if (['option','goal_review','reflection'].includes(n.kind) && f.goal) {
      const g = ref(n,'goal');
      check(sameOwner(g) && f.goal_revision <= g.fields.revision);
      if (n.kind === 'goal_review') {
        const d = g.fields.latest_decision && ref(g,'latest_decision').fields;
        const earlier = d && d.decided_on > f.as_of;
        check(f.as_of >= g.fields.chosen_on &&
          f.goal_revision === (earlier ? d.from_revision : g.fields.revision) &&
          f.criterion_at_review === (earlier && d.prior_criterion || g.fields.success_criterion));
        if (f.account) {
          const account = ref(n,'account');
          check(sameOwner(account) && ref(account,'goal') === g && account.fields.recorded_on <= f.as_of &&
            account.fields.goal_revision === f.goal_revision);
        } else check(f.outcome === 'uncertain');
        if (f.previous_review) {
          const prev = ref(n,'previous_review');
          check(ref(prev,'goal') === g && prev.fields.as_of < f.as_of);
        }
      }
    }
    if (n.kind === 'shared_plan') {
      const key = JSON.stringify([f.plan_id,f.revision]);
      check(!plans.has(key)); plans.add(key);
      check((f.revision === 1) === !f.supersedes);
      if (f.supersedes) {
        const p = ref(n,'supersedes').fields;
        check(p.plan_id === f.plan_id && Number(p.revision)+1 === f.revision && p.issued_at < f.issued_at);
      }
    }
    if (n.kind === 'response') {
      const p = ref(n,'plan_version');
      check(p.fields.issued_at <= f.answered_at && links.get(p.id)!.some(e =>
        e.role === 'participants' && e.to === ref(n,'respondent').id));
    }
    if (n.kind === 'disclosure') {
      const r = ref(n,'source_response');
      check(f.release_state === 'withheld' && ref(r,'plan_version') === ref(n,'plan_version') &&
        ref(r,'respondent') === ref(n,'subject') && r.fields.answered_at <= f.as_of_local);
    }
    if (n.kind === 'milestone') {
      const aspiration = ref(n,'aspiration');
      check(sameOwner(aspiration) && aspiration.fields.revision === f.aspiration_revision);
      if (f.preparation) {
        const prep = ref(n,'preparation');
        check(sameOwner(prep) && prep.fields.revision === f.preparation_revision);
      }
      if (f.earlier_milestone) {
        const earlier = ref(n,'earlier_milestone');
        check(sameOwner(earlier) && ref(earlier,'aspiration') === aspiration && earlier.fields.horizon_year < f.horizon_year);
      }
    }
    if (n.kind === 'observation') {
      check((f.basis === 'self_report' && ref(n,'observer') === ref(n,'subject')) ||
        (f.basis === 'witness' && ref(n,'observer') !== ref(n,'subject')));
    }
    if (n.kind === 'proposal') {
      const t = ref(n,'target');
      check(t.id === f.target_id && t.fields.revision >= f.base_revision);
    }
  }
  function neighbours(id: string) { get(id); return [...links.get(id)!]; }
  // Traversal never uses concept hubs or prose as shortcuts between unrelated stories.
  function path(from: string, to: string) {
    get(from); get(to);
    const seen = new Set([from]);
    const routes = [[from]];
    for (const route of routes) {
      const id = route.at(-1)!;
      if (id === to) return route;
      for (const edge of neighbours(id)) {
        const next = edge.from === id ? edge.to : edge.from;
        if (seen.has(next) || edge.role === 'concept' || ['proposal','evidence','scenario','disclosure'].includes(get(next).kind)) continue;
        routes.push([...route,next]);
        seen.add(next);
      }
    }
    return [];
  }
  return { all, get, ref, neighbours, path };
}
export type Graph = ReturnType<typeof rebuild>;
