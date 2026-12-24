import { answer } from './answer.ts';
import { scenarios } from './household.ts';

for (const scenario of Object.keys(scenarios)) console.log(answer(scenario) + '\n');
