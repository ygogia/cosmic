import { realpathSync } from 'node:fs';
import { mount, modelMounts, run } from './docker.ts';

const vault=realpathSync(process.argv[2]);
const check = `
const assert=require('node:assert/strict');
const fs=require('node:fs');
assert.notEqual(process.getuid(),0);
assert.deepEqual(Object.keys(require('node:os').networkInterfaces()),['lo']);
assert.equal(fs.existsSync('/var/run/docker.sock'),false);
assert.match(fs.readFileSync('/proc/self/status','utf8'),/CapEff:\\s+0+\\n/);
const isCore = process.argv[1]==='core';
assert.equal(fs.existsSync('/vault'),isCore);
if (!isCore) assert.throws(()=>fs.readdirSync('/vault'),/ENOENT/);
assert.equal(fs.existsSync('/model.gguf'),!isCore);
assert.throws(()=>fs.writeFileSync('/read-only-check','',{flag:'wx'}),/EROFS|EACCES/);
if(isCore) {
  assert.ok(fs.readdirSync('/vault').length);
  const mounts=fs.readFileSync('/proc/self/mountinfo','utf8').split('\\n');
  assert.ok(mounts.some(line=>line.includes(' /vault ro,')));
}
console.log(process.argv[1]+' · isolated');
`;
console.log(run([...mount(vault,'/vault'),'--entrypoint','node','cosmic-vault:local','-e',check,'core']));
console.log(run([...modelMounts(),'--entrypoint','node','cosmic-inference:local','-e',check,'model']));
