import { realpathSync } from 'node:fs';
import { run, mount, infer } from './docker.ts';
import { createInterface } from 'node:readline';
import { views } from '../adapters/vault/answers.ts';
import type { Grant } from '../adapters/vault/access.ts';
import { route } from './route.ts';

const [folder,mode,...questions]=process.argv.slice(2);
if (!folder || !['--model','--commands'].includes(mode)) {
  console.error('Usage: node runtime/chat.ts VAULT --commands|--model [question]');
  process.exit(2);
}
const vault=realpathSync(folder);
function reply(question: string) {
  const cmd=question.trim();
  const intent: Grant={id:'offline',vault,actor:'human',principal:'local-operator',destination:'local-console',
    purpose:'classify',rights:mode==='--model'?['infer']:[],scopes:['intent'],revoked:false,expires:Date.now()+90000};
  const view=views.find(v=>v===cmd) ?? (mode==='--model'?route({session:intent,current:()=>intent},cmd,infer):undefined);
  if (!view) return 'Choose a read-only view: '+views.join(', ');
  return run([...mount(vault,'/vault'),'cosmic-vault:local','show','/vault',view]);
}
function print(input: string) {
  try { console.log(reply(input)); }
  catch { console.error('Offline result withheld. Check image, model, vault and permissions.'); process.exitCode=1; }
}
if (questions.length) print(questions.join(' '));
else {
  console.log('Fictional household · '+views.join(', ')+' · exit');
  const chat=createInterface({input:process.stdin,output:process.stdout,prompt:'You › '});
  chat.prompt();
  for await(const line of chat) {
    if (line.trim()==='exit') break;
    print(line);
    chat.prompt();
  }
}
