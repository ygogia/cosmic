import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lstatSync, mkdtempSync } from 'node:fs';
import { localDemo } from './workspace.ts';

const name = process.argv[2];
if (name !== undefined && !/^cosmic-demo-[a-zA-Z0-9]{6}$/.test(name)) {
  throw new Error('Expected the generated demo folder name only');
}
const directory = name ? join(tmpdir(), name) : mkdtempSync(join(tmpdir(), 'cosmic-demo-'));
if (name && (!lstatSync(directory).isDirectory() || !lstatSync(join(directory, 'forecast.sqlite')).isFile())) {
  throw new Error('Expected an existing demo workspace');
}
const results = localDemo(directory);
console.log('Fictional workspace:', directory);
console.table(results);
