import { localDate, integer } from '../../src/project.ts';
import { assess } from '../../src/commitments.ts';
import type { Life, Node } from '../../src/life.ts';
import type { Graph } from './graph.ts';
import { loadVault } from './files.ts';
import { privateAnswer, type Access } from './access.ts';

export const views = ['baseline','delayed','rescheduled','pickup','goals','workshop'] as const;
export type View = typeof views[number];
const cash = 'resource.cash', leave = 'resource.leave';
const movements = ['event.salary','event.emi','event.fees','event.deposit','event.holiday'];

function requireInput(ok: boolean) {
  if (!ok) throw Error('Incomplete or incompatible synthetic inputs');
}

// A closed manifest prevents a deleted debit or an unrelated household from
// silently changing the scope of the January projection.
export function household(g: Graph, view: 'baseline'|'delayed'|'rescheduled'|'pickup', asOf: string) {
  const nodes = new Map<string,Node>();
  function add(n: Node) { nodes.set(n.id,n); return n.id; }
  function person(id: string) {
    return add({id,kind:'person',label:g.get(id,'person').title});
  }
  const owner = person('person.alex');
  function source(id: string) {
    const n = g.get(id,'evidence'), f = n.fields;
    if (f.basis !== 'observed' && f.basis !== 'planned') throw Error('Invalid basis');
    return add({id,kind:'evidence',label:n.title,basis:f.basis,checked:String(f.checked_on),validThrough:String(f.valid_through)});
  }
  function event(id: string, kind: 'movement'|'handoff'|'deadline') {
    const n = g.get(id,kind), duty = g.ref(n,'responsibility'), a = g.ref(duty,'arrangement');
    requireInput(g.ref(duty,'coordinator').id === owner);
    add({kind:'arrangement',id:a.id,label:a.title,domain:String(a.fields.domain)});
    add({kind:'responsibility',id:duty.id,label:duty.title,arrangement:a.id,coordinator:owner,
      beneficiary:person(g.ref(duty,'beneficiary').id)});
    return { id,label:n.title,responsibility:duty.id,date:String(n.fields.date),revision:Number(n.fields.revision),
      evidence:source(g.ref(n,'evidence').id) };
  }
  if (view === 'pickup') {
    const n = g.get('event.pickup','handoff');
    const detail = event(n.id,'handoff');
    const evidence = g.ref(n,'evidence');
    requireInput(evidence.fields.basis === 'observed' && g.ref(evidence,'event') === n &&
      evidence.fields.event_revision === detail.revision);
    const reply = n.fields.prior_response ? g.ref(n,'prior_response') : undefined;
    if (reply) requireInput(g.ref(reply,'event') === n && ['accept','decline'].includes(String(reply.fields.decision)));
    add({...detail,kind:'handoff',time:String(n.fields.time),collector:person(g.ref(n,'collector').id),
      response:reply && {collector:person(g.ref(reply,'respondent').id),revision:Number(reply.fields.event_revision),
        decision:reply.fields.decision as 'accept'|'decline',evidence:source(reply.id)}});
  } else {
    const scenario = g.get('scenario.january','scenario');
    requireInput(g.ref(scenario,'income_event').id === 'event.salary' &&
      g.ref(scenario,'expense_event').id === 'event.deposit' && scenario.fields.as_of === asOf);
    for (const id of [cash,leave]) {
      const n = g.get(id,'resource');
      const unit = id === cash ? 'INR paise' : 'days';
      requireInput(g.ref(n,'owner').id === owner && n.fields.unit === unit);
      add({id,kind:'resource',owner,label:n.title,unit,opening:Number(n.fields.opening),
        floor:Number(n.fields.floor),evidence:source(g.ref(n,'evidence').id)});
    }
    requireInput(g.all.filter(n=>n.kind==='movement' && [cash,leave].includes(g.ref(n,'resource').id)).length === movements.length);
    for (const id of movements) {
      const n = g.get(id,'movement'), resource = g.ref(n,'resource').id;
      const e = event(id,'movement');
      requireInput(resource === (id === 'event.holiday' ? leave : cash) &&
        (id === 'event.salary' ? Number(n.fields.delta)>0 : Number(n.fields.delta)<0));
      if (id === 'event.salary' && view !== 'baseline') e.date = String(scenario.fields.delayed_payday);
      if (id === 'event.deposit' && view === 'rescheduled') e.date = String(scenario.fields.alternate_deposit);
      requireInput(e.date.startsWith('2027-01-'));
      add({...e,kind:'movement',resource,delta:Number(n.fields.delta)});
    }
  }
  const life: Life = {owner,nodes:[...nodes.values()]};
  return assess(life,localDate(asOf));
}

const rupees = (amount: number) => '₹' + (integer(amount)/100).toLocaleString('en-IN',{maximumFractionDigits:2});
function workshop(g: Graph) {
  const options = g.all.filter(n=>n.kind==='scenario' && n.fields.alternatives);
  requireInput(options.length===1);
  const s=options[0], f=s.fields, owner=g.ref(s,'owner');
  const minutes=(clock: string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3));
  const lines=g.neighbours(s.id).filter(e=>e.role==='alternatives').map((edge,i)=>{
    const n=g.get(edge.to,'option'), a=n.fields, goal=g.ref(n,'goal');
    requireInput(g.ref(n,'owner')===owner && g.ref(goal,'owner')===owner && a.goal_revision===goal.fields.revision &&
      a.unit==='INR paise' && a.date===f.date && a.as_of_local===f.as_of_local);
    const cost=integer(Number(a.fee)+2*Number(a.travel_cost_each_way));
    const start=minutes(String(a.start_local))-Number(a.travel_each_way_min);
    const end=minutes(String(a.end_local))+Number(a.travel_each_way_min);
    const elapsed=integer(end-start);
    requireInput(start>=0 && end<=1440 && Number(a.focus_min)<=elapsed);
    const fits=cost<=Number(f.available_paise) && start>=minutes(String(f.window_start)) &&
      end<=minutes(String(f.window_end)) && Number(a.focus_min)<=Number(f.focus_estimate_min);
    let care='';
    if (a.care_plan) {
      const p=g.ref(n,'care_plan');
      requireInput(p.fields.issued_at<=f.as_of_local && p.fields.date===f.date);
      const overlap=Math.max(0,Math.min(end,minutes(String(p.fields.end_local)))-Math.max(start,minutes(String(p.fields.start_local))));
      care=' '+(elapsed-overlap)+' min outside proposed care window. Acceptance unverified.';
    }
    return 'Option '+(i+1)+' · '+rupees(cost)+' · '+elapsed+' min including travel · '+a.focus_min+
      ' min focus. '+(fits?'Within estimates.':'Exceeds an estimate.')+care;
  });
  return lines.join('\n')+'\nLeaving the evening open is also possible.';
}

function answer(graph: Graph, view: View) {
  if (view==='workshop') return workshop(graph);
  if (view==='goals') {
    const goals=graph.all.filter(n=>n.kind==='goal');
    return ['active','paused','achieved','retired'].map(status=>
      goals.filter(n=>n.fields.status===status).length+' '+status).join(' · ')+'. No reminders scheduled.';
  }
  const result=household(graph,view,'2027-01-01');
  if (result.status==='incomplete') return 'Incomplete evidence. Result withheld.';
  if (view==='pickup') return result.findings.length ? 'Current pickup time needs fresh acceptance.' : 'A matching reply is recorded. No action taken.';
  const lines=result.findings.map(f=>{
    const resource=graph.ref(graph.get(f.id),'resource');
    const amount=resource.id===cash ? rupees(f.shortfall!) : f.shortfall+' days';
    return f.date+' · '+(f.reason==='gap'?'projected gap':'below reserve')+' · '+amount;
  });
  if (!result.findings.some(f=>f.reason==='gap')) lines.push('No projected funding gap.');
  const days=result.forecast.closing[leave];
  lines.push('Projected close '+rupees(result.forecast.closing[cash])+' · '+days+' leave '+(days===1?'day':'days')+' remaining.');
  return lines.join('\n');
}

// An embedding supplies the authenticated session. No file paths or grant fields in tool input.
export function vaultTool(access: Access) {
  return {
    name:'cosmic_vault',
    description:'Read a permitted synthetic Markdown summary.',
    parameters:{type:'object',properties:{view:{type:'string',enum:views}},required:['view'],additionalProperties:false},
    async execute(_id:string,input:unknown) {
      if (!input || typeof input!=='object' || !Object.hasOwn(input,'view') ||
          Object.keys(input).length!==1) throw Error('Invalid view');
      const view=(input as {view:View}).view;
      if (!views.includes(view)) throw Error('Invalid view');
      const text=privateAnswer(access,'view:'+view,()=>{
        try { return answer(loadVault(access.session.vault).graph,view); }
        catch { throw Error('Invalid or incomplete vault. Summary withheld.'); }
      });
      return {content:[{type:'text' as const,text:'Fictional · '+view+'\n'+text}]};
    }
  };
}
