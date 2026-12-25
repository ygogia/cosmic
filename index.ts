import { lifeTool } from './examples/life-chat.ts';
import { answer } from './examples/answer.ts';
import { scenarios } from './examples/household.ts';

const tool = {
  name: 'cosmic_forecast',
  label: 'Cosmic forecast',
  description: 'Project one fictional January 2027 household scenario. No personal data or actions.',
  parameters: {
    type: 'object',
    properties: { scenario: { type: 'string', enum: Object.keys(scenarios) } },
    required: ['scenario'],
    additionalProperties: false
  },
  async execute(_id: string, input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)
        || !Object.hasOwn(input, 'scenario') || Object.keys(input).length !== 1) {
      throw new Error('Only a fictional scenario is accepted');
    }
    const text = answer((input as {scenario: unknown}).scenario);
    return { content: [{ type: 'text' as const, text }], details: { synthetic: true } };
  }
};

export default {
  id: 'cosmic-forecast',
  name: 'Cosmic Forecast',
  description: tool.description,
  register(api: { registerTool: (value: typeof tool | typeof lifeTool) => void }) {
    api.registerTool(tool);
    api.registerTool(lifeTool);
  }
};
