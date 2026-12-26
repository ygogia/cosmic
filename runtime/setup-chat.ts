import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const state='.cosmic/openclaw';
const config=state+'/openclaw.json';
const provider='.cosmic/provider.env';
const secret=()=>randomBytes(32).toString('hex');
mkdirSync(state,{recursive:true,mode:0o700});
if (!existsSync(provider)) writeFileSync(provider,'COSMIC_KEY='+secret()+'\n',{flag:'wx',mode:0o600});
const key=readFileSync(provider,'utf8').match(/^COSMIC_KEY=([a-f0-9]{64})\n?$/)?.[1];
if (!key) throw Error('Invalid provider key');
if (!existsSync(config)) {
  const settings={
    gateway:{mode:'local',bind:'lan',terminal:{enabled:false},auth:{mode:'token',token:secret()},
      controlUi:{allowedOrigins:['http://127.0.0.1:18789']}},
    agents:{defaults:{model:{primary:'cosmic/household'},skipBootstrap:true}},
    tools:{toolSearch:false,deny:['*']},
    browser:{enabled:false},
    models:{providers:{cosmic:{baseUrl:'http://summaries:8081/v1',api:'openai-completions',apiKey:key,
      models:[{id:'household',name:'Cosmic Test Data',contextWindow:32768,maxTokens:1024}]}}},
    update:{checkOnStart:false}
  };
  writeFileSync(config,JSON.stringify(settings,null,2)+'\n',{flag:'wx',mode:0o600});
}
