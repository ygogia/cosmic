import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, renameSync, symlinkSync, rmSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadVault } from '../adapters/vault/files.ts';

test('rebuild from disk preserves IDs across renames and rejects bad targets or links', t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(),'cosmic-graph-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  function put(name:string, data:string) {
    writeFileSync(join(root,name+'.md'),'---\n'+data+'\n---\n[[untrusted prose]]');
  }
  for (const kind of ['person','value']) put(kind,'id: concept.'+kind+'\nkind: definition\nversion: 1');
  const person='id: p\nkind: person\nconcept: "[[Person]]"';
  put('Pat',person);
  const value='id: v\nkind: value\nconcept: "[[Value]]"\nexpressed_on: 2027-01-01\nbasis: self_report\nowner: ';
  put('Joy',value+'"[[Pat]]"');
  const first = loadVault(root);
  assert.deepEqual(first.graph.path('v','p'),['v','p']);
  assert.equal(loadVault(root).version,first.version);
  renameSync(join(root,'Pat.md'),join(root,'Lee.md'));
  assert.throws(()=>loadVault(root),/reference/);
  put('Joy',value+'"[[Person]]"');
  assert.throws(()=>loadVault(root),/reference/);
  put('Joy',value+'"[[Lee]]"');
  assert.equal(loadVault(root).graph.ref(first.graph.get('v'),'owner').id,'p');
  assert.notEqual(loadVault(root).version,first.version);
  put('Duplicate',person);
  assert.throws(()=>loadVault(root),/Ambiguous/);
  symlinkSync(tmpdir(),join(root,'escape'));
  assert.throws(()=>loadVault(root),/Links/);
});
