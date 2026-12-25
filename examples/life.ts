import { lstatSync, mkdtempSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { createLife, readLife } from '../storage/life.ts';
import { latestReceipt, simulate, watchStatus } from '../storage/watch.ts';
import { fictionalLife, today } from './life-household.ts';
import { demoAuthority, describe, lifeAnswer, views } from './life-chat.ts';

const args = process.argv.slice(2);
const resume = args[0] === '--resume';
const chat = resume || args[0] === '--chat';
if (resume ? args.length !== 2 || !/^cosmic-household-[A-Za-z0-9]{6}$/.test(args[1])
           : args.length > 1 || args.length === 1 && !chat && args[0] !== '--watch-demo') {
  throw Error('Use --chat, --resume with a generated name, or --watch-demo');
}
const dir = resume ? join(tmpdir(), args[1]) : mkdtempSync(join(tmpdir(), 'cosmic-household-'));
if (!lstatSync(dir).isDirectory()) throw Error('Invalid workspace');
if (resume) {
  if (!lstatSync(join(dir, 'life.sqlite')).isFile()) throw Error('Invalid database');
} else createLife(dir, fictionalLife());

function access() {
  const { session, grant } = demoAuthority();
  return { session, grant: { ...grant!, runChecks: true, manageWatch: true } };
}
const commands = ['propose', 'accept', 'pause', 'resume', 'remove', 'revoke', 'dispatch'] as const;
const help = [
  'Explore · ' + views.join(', '),
  'Watch · propose, accept, status, check, dispatch, inbox, pause, resume, revoke, remove',
  'Use exit to close. All checks are manual simulations. Nothing leaves the device.'
].join('\n');

function answer(command: string) {
  if (command === 'help') return help;
  if (views.some(view => command === view)) {
    return lifeAnswer({ view: command }, today, access, () => readLife(dir).life);
  }
  if (command === 'inbox') {
    const receipt = latestReceipt(dir, today, access);
    if (!receipt) return 'The simulated inbox is empty.';
    return ['Simulated alert ' + receipt.episode, ...receipt.findings.map(f => describe(receipt.life, f))].join('\n');
  }
  const operation = commands.find(item => item === command);
  if (operation) {
    const result = simulate(dir, operation, today + 'T09:00', access);
    if (operation === 'propose') return [
      'Proposed · Check the fictional household for open commitments.',
      'Trigger · Each simulated morning or change through 7 Jan 2027.',
      'Destination · Alex’s private demo inbox. Quiet from 21:00 to 08:00.',
      'Type accept to enable the simulation. No background job will start.'
    ].join('\n');
    if (operation !== 'dispatch') return 'Simulated watch · ' + result;
  } else if (command === 'check') {
    simulate(dir, { trigger: 'schedule', event: crypto.randomUUID() }, today + 'T09:00', access);
  } else if (command !== 'status') {
    return 'Unknown command. Type help for choices.';
  }
  const state = watchStatus(dir, today, access());
  if (!state) return 'No watch. Type propose to preview one.';
  return [state.status, 'checks ' + state.checks, 'last result ' + (state.outcome ?? 'none'),
    state.queued ? 'alert waiting' : 'nothing waiting', 'inbox ' + state.alerts].join(' · ');
}

try {
  if (chat) {
    console.log('Cosmic  /  Fictional household\nReopen with node examples/life.ts --resume ' + basename(dir));
    console.log(help + '\n\n' + answer('overview'));
    const input = createInterface({ input: process.stdin, output: process.stdout, prompt: '\nYou › ' });
    input.prompt();
    for await (const line of input) {
      const command = line.trim().toLowerCase();
      if (command === 'exit') { input.close(); break; }
      try {
        console.log('\nCosmic › ' + answer(command));
      } catch {
        console.log('Unavailable. Check the watch status, current permissions and workspace.');
      }
      input.prompt();
    }
  } else {
    const script = args[0] === '--watch-demo'
      ? ['propose', 'accept', 'check', 'check', 'dispatch', 'inbox', 'pause']
      : ['overview', 'pickup', 'connections', 'delayed', 'rescheduled'];
    for (const command of script) console.log('\nYou › ' + command + '\n' + answer(command));
  }
} finally {
  if (!chat) rmSync(dir, { recursive: true, force: true });
}
