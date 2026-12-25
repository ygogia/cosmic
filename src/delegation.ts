import { localDate } from './project.ts';
import { assess, type Finding } from './commitments.ts';
import type { Life } from './life.ts';

export type Session = { caller: string; destination: string; private: boolean };
export type Grant = {
  id: string; owner: string; destination: string; through: string;
  readLife: boolean; releaseSummary: boolean; runChecks: boolean; manageWatch: boolean;
};
export type Authority = { session: Session; grant?: Grant };
type Snapshot = { version: number; life: Life };
type Run = { event: string; trigger: 'schedule' | 'change'; at: string; version: number; outcome: string };
type Alert = { episode: number; version: number; findings: Finding[] };
export type Watch = {
  owner: string; destination: string; grantId: string; through: string;
  status: 'proposed' | 'active' | 'paused' | 'revoked' | 'removed';
  runs: Run[]; inbox: Alert[]; pending?: Alert; delivered?: string; episode: number; last: string;
};
export type Action = 'propose' | 'accept' | 'pause' | 'resume' | 'remove' | 'revoke' | 'dispatch'
  | { trigger: Run['trigger']; event: string };

export function permit(auth: Authority, date: string) {
  const { grant, session } = auth;
  if (!grant || !grant.id.trim() || !session.caller.trim() || !session.destination.trim() ||
      session.private !== true || session.caller !== grant.owner || session.destination !== grant.destination ||
      grant.readLife !== true || grant.releaseSummary !== true || localDate(date) > localDate(grant.through)) {
    throw Error('Access denied');
  }
  return grant;
}

export function inspect(auth: Authority, date: string, watch: Watch) {
  const grant = permit(auth, date);
  if (watch.owner !== grant.owner || watch.destination !== grant.destination || watch.grantId !== grant.id ||
      watch.through !== grant.through || watch.status === 'revoked') throw Error('Access denied');
  return grant;
}

function clock(at: string) {
  if (!/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw Error('Invalid local time');
  return localDate(at.slice(0, 10));
}

// Pure transition for one fixed policy. The harness commits the inbox and decision together.
export function transition(previous: Watch | undefined, action: Action, at: string, access: () => Authority,
                           load: () => Snapshot): Watch {
  const date = clock(at);
  const auth = access();
  const current = previous && structuredClone(previous);
  if (current && at < current.last) throw Error('Out-of-order clock');
  if (action === 'propose') {
    const grant = permit(auth, date);
    if (current || grant.manageWatch !== true) throw Error('Cannot propose watch');
    return { owner: grant.owner, destination: grant.destination, grantId: grant.id, through: grant.through,
      status: 'proposed', runs: [], inbox: [], episode: 0, last: at };
  }
  if (!current || current.status === 'removed' || current.status === 'revoked') throw Error('Watch unavailable');
  current.last = at;
  // The owner can stop work even after the grant expires or disappears.
  if (action === 'revoke' || action === 'remove' || action === 'pause') {
    if (auth.session.caller !== current.owner || auth.session.private !== true ||
        auth.session.destination !== current.destination) throw Error('Access denied');
    if (action === 'pause' && current.status !== 'active') throw Error('Watch inactive');
    current.status = action === 'pause' ? 'paused' : action === 'revoke' ? 'revoked' : 'removed';
    delete current.pending;
    return current;
  }
  const grant = inspect(auth, date, current);
  if (grant.runChecks !== true) throw Error('Access denied');
  if (action === 'accept' || action === 'resume') {
    const required = action === 'accept' ? 'proposed' : 'paused';
    if (current.status !== required || grant.manageWatch !== true) throw Error('Activation denied');
    current.status = 'active';
    return current;
  }
  if (current.status !== 'active') throw Error('Watch inactive');
  const dispatch = action === 'dispatch';
  if (dispatch) {
    if (!current.pending || at.slice(11) < '08:00' || at.slice(11) >= '21:00') return current;
  } else {
    if (!['schedule', 'change'].includes(action.trigger) || !action.event.trim()) throw Error('Invalid trigger');
    if (current.runs.some(run => run.event === action.event)) return current;
  }

  const { life, version } = load();
  if (life.owner !== current.owner) throw Error('Access denied');
  const result = assess(life, date);
  if (inspect(access(), date, current).runChecks !== true) throw Error('Access denied');
  const findings = result.status === 'checked' ? result.findings : undefined;
  const key = JSON.stringify(findings);
  if (dispatch) {
    const item = current.pending!;
    if (findings && version === item.version && key === JSON.stringify(item.findings)) {
      current.inbox.push(item);
      current.delivered = key;
    }
    delete current.pending;
    return current;
  }

  let outcome: string;
  if (!findings || !findings.length || current.delivered === key) {
    delete current.pending;
    if (findings && !findings.length) delete current.delivered;
    outcome = !findings ? 'incomplete' : findings.length ? 'unchanged' : 'clear';
  } else {
    const same = current.pending && JSON.stringify(current.pending.findings) === key;
    if (!same) current.episode++;
    current.pending = { episode: current.episode, findings, version };
    outcome = same ? 'unchanged' : 'queued';
  }
  current.runs.push({ ...action, at, version, outcome });
  return current;
}
