// Keep the single-use administrator URL out of terminal output and history.
import { execFileSync } from 'node:child_process';
const invoke=(command:string,args:string[])=>execFileSync(command,args,{
  encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:90000
});
try {
  const out=invoke('docker',['exec','cosmic-chat-gateway-1','openclaw','dashboard','--json','--browser-only']);
  const link=new URL(JSON.parse(out).browserUrl);
  if (link.protocol!=='http:' || link.port!=='18789' || link.username || link.password) throw Error();
  link.hostname='127.0.0.1';
  invoke(process.platform==='darwin'?'open':'xdg-open',[link.href]);
} catch {
  console.error('Could not open local chat. Check Docker, gateway readiness and the browser launcher.');
  process.exitCode=1;
}
