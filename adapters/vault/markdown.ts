import { parseDocument, isMap, isAlias, isNode, visit } from 'yaml';
import { localDate } from '../../src/project.ts';

export type Properties = Record<string, string | number | readonly string[]>;
export type Note = { id: string; kind: string; title: string; fields: Properties };

// A closed, flat property vocabulary. A question mark marks an optional field.
const schemas: Record<string,string> = {
  guide: '', template: '', definition: 'version',
  proposal: 'target target_id base_revision status basis_note proposed_date?',
  person: '', relationship: 'from_person to_person relation as_of? start_year?',
  role: 'person arrangement role_name as_of? starts_on? ends_on? end_recorded_on? begins_with? ends_with?',
  arrangement: 'domain', responsibility: 'arrangement coordinator beneficiary agreed_on? basis?',
  resource: 'owner unit opening floor evidence',
  movement: 'date revision responsibility evidence resource delta',
  deadline: 'date revision responsibility evidence',
  handoff: 'date revision responsibility evidence time collector prior_response?',
  evidence: 'basis source checked_on valid_through event? event_revision? respondent? decision? subject? scope? service_date? revision?',
  observation: 'subject observer observed_on recorded_on context basis related_skill?',
  goal: 'owner supports status revision chosen_on success_criterion review_on? possible_means? domains? latest_decision? draws_on? protected_by?',
  goal_review: 'owner as_of goal goal_revision criterion_at_review outcome account? previous_review?',
  decision: 'owner decided_on goal from_revision to_revision from_status to_status informed_by prior_criterion? revised_criterion?',
  aspiration: 'owner revision expressed_on basis domains? guided_by? horizon_year?',
  belief: 'owner expressed_on informed_by certainty',
  preference: 'owner expressed_on basis context',
  memory: 'owner recorded_on basis experienced_on? period?',
  identity: 'owner basis expressed_on', value: 'owner expressed_on basis informed_by?',
  need: 'owner basis expressed_on context domains? related_transition?',
  reflection: 'owner recorded_on basis goal? goal_revision? domains? activity?',
  obligation: 'owner arrangement responsibility basis as_of', possession: 'holder tenure as_of',
  activity: 'owner status domains? potential_participant? possible_item? possible_setting? as_of? community? date? start_local? end_local?',
  environment: 'as_of basis', community: 'as_of basis domains?',
  'trade-off': 'owner as_of first_goal first_revision second_goal second_revision decline_option limit options',
  life_transition: 'owner basis date recorded_on affected_habit? domains?',
  boundary: 'owner basis starts_on ends_on weekday start_local end_local protects scope',
  habit: 'owner basis activity observed_from observed_through recorded_on pattern status as_of',
  capability: 'owner basis as_of task',
  shared_plan: 'plan_id revision issued_at responsibility coordinator beneficiary task location clock participants date start_local end_local supersedes?',
  response: 'respondent plan_version answer answered_at basis',
  disclosure: 'subject recipient purpose plan_version source_response fields as_of_local release_state',
  milestone: 'owner aspiration aspiration_revision horizon_year status criterion earlier_milestone? preparation? preparation_revision?',
  option: 'owner goal goal_revision as_of_local date basis unit start_local end_local travel_each_way_min fee travel_cost_each_way focus_min care_plan?',
  scenario: 'as_of? income_event? expense_event? delayed_payday? alternate_deposit? owner? as_of_local? date? window_start? window_end? available_paise? focus_estimate_min? alternatives? decline_option?'
};
const lists = new Set(['domains','possible_means','participants','options','fields','alternatives']);
const amounts = new Set(['opening','floor','delta','available_paise','fee','travel_cost_each_way','focus_min','travel_each_way_min','focus_estimate_min']);
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
const clean = (v: unknown): v is string => typeof v === 'string' && !!v.trim() &&
  v.length <= 2048 && v.isWellFormed() && !/[\x00-\x1f\x7f]/.test(v);

const dates = new Set(['expressed_on','recorded_on','as_of','experienced_on','decided_on','chosen_on',
  'review_on','starts_on','ends_on','end_recorded_on','observed_from','observed_through','observed_on',
  'date','checked_on','valid_through','delayed_payday','alternate_deposit','proposed_date','service_date','agreed_on']);

function check(key: string, value: unknown) {
  if (lists.has(key)) return Array.isArray(value) && value.length > 0 && value.every(clean)
    && new Set(value).size === value.length;
  if (amounts.has(key)) return typeof value === 'number' && Number.isSafeInteger(value) &&
    (['opening','floor','delta'].includes(key) || value >= 0);
  if (key === 'version' || key.endsWith('revision') || key.endsWith('_year'))
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
  if (!clean(value)) return false;
  if (['as_of_local','issued_at','answered_at'].includes(key))
    return value.length === 16 && !!localDate(value.slice(0,10)) && value[10] === 'T' && clock.test(value.slice(11));
  if (['time','start_local','end_local','window_start','window_end'].includes(key)) return clock.test(value);
  if (dates.has(key)) return !!localDate(value);
  return true;
}

export function frontmatter(source: string) {
  const match = /^(?:\uFEFF)?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
  if (!match || match[1].length > 16384) throw Error('Expected bounded frontmatter');
  const doc = parseDocument(match[1], { schema: 'core', uniqueKeys: true, strict: true });
  if (!isMap(doc.contents) || doc.errors.length || doc.warnings.length) throw Error('Invalid YAML');
  visit(doc, (_, node) => {
    if (isAlias(node) || (isNode(node) && ('anchor' in node && node.anchor || node.tag))) throw Error('Unsupported YAML feature');
  });
  return { doc, body: source.slice(match[0].length), newline: match[0].includes('\r\n') ? '\r\n' : '\n' };
}

export function parseNote(title: string, source: string): Note {
  try {
    if (!clean(title) || /[\[\]#|/\\]/.test(title)) throw Error();
    const { doc } = frontmatter(source);
    const fields = doc.toJS({ maxAliasCount: 0 }) as Properties;
    const { id, kind } = fields;
    if (typeof id !== 'string' || !/^[a-z][a-z0-9_.-]{0,127}$/.test(id) ||
        typeof kind !== 'string' || !Object.hasOwn(schemas,kind)) throw Error();
    const editorial = ['guide','template','definition','proposal'].includes(kind);
    const spec = ('id kind ' + (editorial ? '' : 'concept ') + schemas[kind]).trim().split(' ');
    const allowed = new Set(spec.map(k => k.replace(/\?$/, '')));
    if (spec.some(k => !k.endsWith('?') && !Object.hasOwn(fields,k))) throw Error();
    for (const [k,v] of Object.entries(fields)) {
      if (!allowed.has(k) || !check(k,v)) throw Error();
      if (Array.isArray(v)) Object.freeze(v);
    }
    if (fields.checked_on > fields.valid_through || fields.starts_on > fields.ends_on ||
        fields.start_local >= fields.end_local || fields.window_start >= fields.window_end ||
        fields.observed_on > fields.recorded_on || fields.observed_from > fields.observed_through) throw Error();
    if (kind === 'goal' && !['active','paused','achieved','retired'].includes(String(fields.status))) throw Error();
    if (kind === 'response' && !['accept','decline','withdraw'].includes(String(fields.answer))) throw Error();
    if (kind === 'goal_review' && !['open','uncertain','reported_met'].includes(String(fields.outcome))) throw Error();
    if ((kind === 'reflection' && !!fields.goal !== !!fields.goal_revision) ||
        (kind === 'milestone' && !!fields.preparation !== !!fields.preparation_revision)) throw Error();
    if (kind === 'scenario') {
      const expected = fields.income_event ? 'as_of income_event expense_event delayed_payday alternate_deposit'
        : 'owner as_of_local date window_start window_end available_paise focus_estimate_min alternatives decline_option';
      if (Object.keys(fields).length !== expected.split(' ').length + 3 ||
          expected.split(' ').some(k => !Object.hasOwn(fields,k))) throw Error();
    }
    return Object.freeze({ id, kind, title, fields: Object.freeze(fields) });
  } catch {
    // Parser diagnostics can include private excerpts.
    throw Error('Invalid note title, frontmatter or schema');
  }
}
