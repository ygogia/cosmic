import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { views, vaultTool } from '../adapters/vault/answers.ts';
import type { Grant } from '../adapters/vault/access.ts';
import { grammar, routeAsync } from './route.ts';

// Accept only the final text turn. Never forward the system prompt, tool
// definitions, prior answers, or a user-supplied grant to the classifier.
export function question(messages: unknown) {
  const last=Array.isArray(messages) && messages.at(-1);
  if (last?.role!=='user') return '';
  const input=last.content;
  const text=Array.isArray(input) && input.length===1 && input[0]?.type==='text' ? input[0].text : input;
  if (typeof text!=='string') return '';
  const turn=text.trim().replace(/^\[[^\]\n]{1,100}\d{2}:\d{2}[^\]\n]*\]\s*/, '');
  const plain=turn.replace(/^Conversation info: ⟦openclaw:ctx⟧\n\x60{3}json\n[^]*?\n\x60{3}\n\n/,'');
  // Scheduled turns can include scheduler instructions around a fixed view.
  const scheduled=plain.match(/(?:^|\s)COSMIC_DEMO_VIEW=([a-z]+)(?:\s|$)/);
  if (scheduled) return views.find(v=>v===scheduled[1]) ?? '';
  return plain;
}

async function infer(prompt:string) {
  const res=await fetch('http://classifier:8080/completion',{
    method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
    body:JSON.stringify({prompt,grammar,n_predict:12,temperature:0,cache_prompt:false})
  });
  if (!res.ok) throw Error('Classifier unavailable');
  return (await res.json()).content;
}

export async function summary(vault:string, input:string, classify=infer) {
  const grant:Grant={actor:'assistant',principal:'local-demo',destination:'openclaw',purpose:'synthetic summary',
    vault,id:randomUUID(),revoked:false,expires:Date.now()+45000,
    rights:['infer','read','release'],scopes:['intent',...views.map(v=>'view:'+v)]};
  const access={session:grant,current:()=>grant};
  const view=views.find(v=>input===v) ?? await routeAsync(access,input,classify);
  if (!view) return 'Choose a fictional read-only view: '+views.join(', ');
  return (await vaultTool(access).execute('',{view})).content[0].text;
}

// OpenClaw's chat-completions transport, scoped to one synthetic household.
export function provider(key:string,vault:string) {
  if (!key || key.length<32) throw Error('Missing local provider key');
  return createServer({requestTimeout:10000},async (req,res)=>{
    if (req.method!=='POST' || req.url!=='/v1/chat/completions') return res.writeHead(404).end();
    if (req.headers.authorization!=='Bearer '+key) return res.writeHead(401).end();
    try {
      let body='';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body+=chunk;
        if (body.length>262144) return res.writeHead(413).end();
      }
      const {model,messages,stream}=JSON.parse(body);
      if (model!=='household') return res.writeHead(400).end();
      const content=await summary(vault,question(messages));
      const meta={id:'chatcmpl-'+randomUUID(),model,created:Math.floor(Date.now()/1000)};
      const message={role:'assistant',content};
      if (!stream) {
        res.setHeader('Content-Type','application/json');
        return res.end(JSON.stringify({...meta,object:'chat.completion',choices:[{index:0,message,finish_reason:'stop'}]}));
      }
      res.setHeader('Content-Type','text/event-stream');
      for (const [delta,finish_reason] of [[message,null],[{},'stop']]) {
        const data={...meta,object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason}]};
        res.write('data: '+JSON.stringify(data)+'\n\n');
      }
      res.end('data: [DONE]\n\n');
    } catch {
      res.writeHead(503).end('Synthetic result withheld.');
    }
  });
}

if (import.meta.main) provider(process.env.COSMIC_KEY ?? '', '/vault').listen(8081,'0.0.0.0');
