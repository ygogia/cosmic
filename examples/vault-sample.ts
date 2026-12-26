import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { baseline, household, scenarios } from './household.ts';

// Portable, deliberately small generated fixture. No user vault in source control.
export function sample(root: string) {
  mkdirSync(root,{mode:0o700});
  const link = (name:string) => '[['+name+']]';
  function note(name:string,id:string,kind:string,properties:Record<string,unknown>) {
    const concept = ['movement','handoff'].includes(kind) ? 'event' : kind;
    const data = {id,kind,...(kind==='definition'?{}:{concept:link('type-'+concept)}),...properties};
    writeFileSync(join(root,name+'.md'),'---\n'+stringify(data)+'---\n\n# '+name+'\n',{flag:'wx'});
  }
  for (const type of ['person','arrangement','responsibility','event','resource','evidence','scenario','aspiration','goal','option','shared_plan'])
    note('type-'+type,'concept.'+type,'definition',{version:1});
  for(const person of ['alex','lee','sam']) note(person,'person.'+person,'person',{});
  const owner=link('alex'),today='2027-01-01';
  note('household','arrangement.home','arrangement',{domain:'household'});
  note('plan','responsibility.plan','responsibility',{arrangement:link('household'),coordinator:owner,beneficiary:owner});
  const basis={source:'fixture',checked_on:today,valid_through:'2027-01-31'};
  note('statement','evidence.open','evidence',{...basis,basis:'observed'});
  note('schedule','evidence.plan','evidence',{...basis,basis:'planned'});
  for(const [name,r] of Object.entries(household))
    note(name,'resource.'+name,'resource',{...r,owner,evidence:link('statement')});
  for(const {id,resource,date,delta} of baseline)
    note(id,'event.'+id,'movement',{resource:link(resource),date,delta,revision:1,
      responsibility:link('plan'),evidence:link('schedule')});
  note('january','scenario.january','scenario',{as_of:today,income_event:link('salary'),
    expense_event:link('deposit'),delayed_payday:scenarios.delayed.salary,alternate_deposit:scenarios.rescheduled.deposit});
  note('school','evidence.school','evidence',{...basis,basis:'observed',event:link('pickup'),event_revision:2});
  note('reply','evidence.reply','evidence',{...basis,basis:'observed',event:link('pickup'),event_revision:1,
    respondent:link('lee'),decision:'accept'});
  note('pickup','event.pickup','handoff',{date:'2027-01-05',time:'13:00',revision:2,collector:link('lee'),
    responsibility:link('plan'),evidence:link('school'),prior_response:link('reply')});
  note('learn','aspiration.learn','aspiration',{owner,expressed_on:today,basis:'self_report',revision:1});
  note('draw','goal.draw','goal',{owner,supports:link('learn'),status:'active',revision:1,
    chosen_on:today,success_criterion:'Finish one sketch'});
  // Separate March comparison, with the same units and conditional travel as the full vault.
  const date='2027-03-06', as_of_local='2027-03-03T12:05';
  const hours={date,start_local:'18:00',end_local:'20:00'};
  note('shift','shared_plan.shift','shared_plan',{...hours,plan_id:'shift',revision:1,issued_at:'2027-03-03T10:00',
    responsibility:link('plan'),coordinator:owner,beneficiary:owner,participants:[link('lee')],
    task:'Coverage',location:'Home',clock:'Local'});
  const option={date,owner,goal:link('draw'),goal_revision:1,as_of_local,unit:'INR paise',basis:'fictional_estimate'};
  note('workshop','option.class','option',{...option,...hours,travel_each_way_min:30,fee:100000,
    travel_cost_each_way:15000,focus_min:120,care_plan:link('shift')});
  note('solo','option.solo','option',{...option,start_local:'20:30',end_local:'21:00',
    travel_each_way_min:0,fee:0,travel_cost_each_way:0,focus_min:30});
  note('evening','scenario.evening','scenario',{date,owner,as_of_local,window_start:'17:30',window_end:'21:00',
    available_paise:150000,focus_estimate_min:90,alternatives:[link('workshop'),link('solo')],decline_option:'Wait'});
}
