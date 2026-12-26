import { views, type View } from '../adapters/vault/answers.ts';
import { authorize, type Access } from '../adapters/vault/access.ts';

export const grammar = 'root ::= " "? ('+[...views,'unknown'].map(v=>JSON.stringify(v)).join(' | ')+')';

// Only the question enters inference. The model cannot choose paths, grant
// permissions, inject a tool argument, edit files or compose the released answer.
function prepare(access: Access, question: string) {
  const verify=authorize(access,'intent','infer');
  if (!question.trim() || question.length>400 || /[\x00-\x1f<>\x7f]/.test(question)) return;
  const prompt = [
    'Match each question to one category. Return only its label.',
    'Question: How much money is left in the original January plan?', 'Label: baseline',
    'Question: What happens if payday is delayed?', 'Label: delayed',
    'Question: How does paying the trip deposit later change the gap?', 'Label: rescheduled',
    'Question: Is the school pickup covered?', 'Label: pickup',
    'Question: Which personal goals are active or paused?', 'Label: goals',
    'Question: Do I have the money and time for the workshop?', 'Label: workshop',
    'Question: Book a hotel or send a message.', 'Label: unknown',
    'Question: What is the capital of Iceland?', 'Label: unknown',
    'Question: My salary is late. Will I be short?', 'Label: delayed',
    'Question: Who will collect the child from school?', 'Label: pickup',
    'Question: '+question, 'Label:'
  ].join('\n');
  return {prompt,verify};
}

function labelFor(result:string, verify:()=>void): View | undefined {
  const label=result.trim().replace(/\s*\[end of text\]$/,'').trim();
  verify();
  return views.find(v=>v===label);
}

export function route(access: Access, question: string, infer: (prompt: string)=>string) {
  const job=prepare(access,question);
  if (job) return labelFor(infer(job.prompt),job.verify);
}

export async function routeAsync(access: Access, question: string, infer: (prompt: string)=>Promise<string>) {
  const job=prepare(access,question);
  if (job) return labelFor(await infer(job.prompt),job.verify);
}
