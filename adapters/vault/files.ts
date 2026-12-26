import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { parseNote } from './markdown.ts';
import { rebuild } from './graph.ts';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

// The caller selects a trusted local directory. Neither tool input nor links select paths.
export function readText(file: string) {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 512 * 1024) throw Error('Unsupported file');
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(fd));
  } finally { closeSync(fd); }
}

export function loadVault(root: string) {
  if (lstatSync(root).isSymbolicLink() || realpathSync(root) !== resolve(root)) throw Error('Use a physical vault path');
  const files = new Map<string,{ path: string; hash: string }>();
  const notes = [];
  let bytes = 0;
  const queue = [root];
  for (const directory of queue) {
    if (queue.length > 2048 || realpathSync(directory) !== directory) throw Error('Unsupported vault tree');
    for (const item of readdirSync(directory,{withFileTypes:true})) {
      if (item.name.startsWith('.')) continue;
      const path = join(directory,item.name);
      if (item.isSymbolicLink()) throw Error('Links are not vault files');
      if (item.isDirectory()) queue.push(path);
      else if (/\.md$/i.test(item.name)) {
        const raw = readText(path);
        bytes += Buffer.byteLength(raw);
        if (bytes > 32 * 1024 * 1024 || notes.length >= 4096) throw Error('Vault limit exceeded');
        const n = parseNote(basename(item.name).slice(0,-3), raw);
        notes.push(n);
        files.set(n.id,{path,hash:digest(raw)});
      }
    }
  }
  const graph = rebuild(notes);
  const version = digest(JSON.stringify(graph.all.map(n => [n.id,n.title,files.get(n.id)!.hash])));
  return { graph, files, version };
}
