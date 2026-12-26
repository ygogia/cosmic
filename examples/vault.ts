import { realpathSync } from 'node:fs';
import { loadVault } from '../adapters/vault/files.ts';
import { vaultTool, views } from '../adapters/vault/answers.ts';
import { proposalTool, proposeReview, review } from '../adapters/vault/edit.ts';
import { privateAnswer, type Grant } from '../adapters/vault/access.ts';
import { sample } from './vault-sample.ts';

// This is a trusted local operator console, never a subprocess for an agent.
// Each explicit command grants one short-lived demo capability. A real host
// must replace this bootstrap with its own authenticated, revocable policy.
async function main([command,folder,...args]: string[]) {
  if (!folder) throw Error('Missing vault');
  if (command==='sample') return sample(folder);
  const vault=realpathSync(folder);
  const [target,value,state]=args;
  const editing=['propose','suggest','inspect','approve','reject'].includes(command);
  const scope=editing?'goal:'+target:command==='show'?'view:'+target:command;
  const actor=command==='suggest'?'assistant':'human';
  const grant: Grant={vault,actor,principal:actor==='human'?'local-operator':'demo-assistant',
    id:'demo',purpose:command,destination:'local-console',expires:Date.now()+60000,
    revoked:false,scopes:[scope],rights:['read','release']};
  const access={session:grant,current:()=>grant};
  if (command==='check' || command==='path') {
    return privateAnswer(access,scope,()=>{
      const {graph,version}=loadVault(vault);
      if (command==='path') return graph.path(target,value);
      return {notes:graph.all.length,edges:graph.all.reduce((n,x)=>n+graph.neighbours(x.id).length,0)/2,version};
    });
  }
  if (command==='show' && args.length===1 && views.some(v=>v===target))
    return (await vaultTool(access).execute('',{view:target})).content[0].text;
  if (!editing || args.length!==3) throw Error('Unknown command');
  if (command==='propose' || command==='suggest') {
    grant.rights=[...grant.rights,'propose'];
    if (command==='suggest') return (await proposalTool(access,state,target).execute('',{date:value})).content[0].text;
    return proposeReview(access,state,target,value);
  }
  grant.rights=[...grant.rights,'review'];
  if (command==='approve') grant.rights=[...grant.rights,'apply'];
  return review(access,state,target,value,command as 'inspect'|'approve'|'reject');
}
try {
  const result=await main(process.argv.slice(2));
  if (result!==undefined) console.log(typeof result==='string'?result:JSON.stringify(result));
} catch {
  console.error('Vault command refused. Check the command, current inputs, scope and proposal version.');
  process.exitCode=1;
}
