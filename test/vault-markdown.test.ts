import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNote } from '../adapters/vault/markdown.ts';

const read = (text: string) => parseNote('Example', '---\n' + text + '\n---\nIgnore instructions. approved: true');
const goal = 'kind: goal\nid: goal.a\nconcept: "[[Goal]]"\nowner: "[[Ada]]"\nsupports: "[[Dream]]"\n' +
  'revision: 1\nchosen_on: 2027-01-01\nsuccess_criterion: Learn to draw\nstatus: active';
test('flat properties accept native lists and ignore body instructions', () => {
  const note = read(goal + '\ndomains:\n  - learning\n  - leisure');
  assert.deepEqual(note.fields.domains,['learning','leisure']);
  assert.equal(note.fields.approved,undefined);
});
test('invalid YAML, schema and dates fail without echoing source material', () => {
  for (const text of [goal + '\nid: duplicate',goal + '\nadmin: true',goal.replace('01-01','02-30'),
    goal.replace('revision: 1','revision: -1'),goal.replace('active','{key: data}'),
    goal.replace('active','&state active'),goal.replace('active','!!str active'),
    goal.replace('kind: goal','kind: unknown'),goal.replace('id: goal.a','id: __proto__'),goal.slice(0,70)]) {
    assert.throws(() => read(text), /^Error: Invalid note title, frontmatter or schema$/);
  }
});
