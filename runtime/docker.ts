import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { grammar } from './route.ts';

const desktop='/Applications/Docker.app/Contents/Resources/bin/docker';
const docker=process.env.COSMIC_DOCKER || (process.platform==='darwin' && existsSync(desktop) ? desktop : 'docker');
// On Linux, match the non-root operator so owner-only synthetic files stay private.
const uid=process.platform==='linux' && process.getuid?.() || 65534;
const isolated=['run','--rm','--pull','never','--network','none','--read-only','--cap-drop','ALL',
  '--security-opt','no-new-privileges','--user',uid+':65534','--pids-limit','64',
  '--memory','2g','--cpus','4','--log-driver','none','--tmpfs','/tmp:size=16m,noexec,nosuid'];
export function mount(path: string, destination: string) {
  if (/[,:]/.test(path)) throw Error('Unsupported path');
  return ['--mount','type=bind,source='+path+',target='+destination+',readonly'];
}
export function run(args: string[], input?: string) {
  return execFileSync(docker,[...isolated,...args],{
    encoding:'utf8',input,timeout:60000,maxBuffer:65536,stdio:['pipe','pipe','pipe']
  }).trim();
}
export function modelMounts() {
  return [...mount(resolve('.cosmic/inference/linux'),'/opt/llama'),
    ...mount(resolve('.cosmic/inference/qwen3.gguf'),'/model.gguf')];
}
export function infer(prompt: string) {
  return run(['-i',...modelMounts(),
    'cosmic-inference:local','--grammar',grammar,'-f','/dev/stdin'],prompt);
}
