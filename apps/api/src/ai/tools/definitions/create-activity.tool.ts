import type { ToolDefinition } from '../../interfaces/tool-definition.interface';

export const createActivityTool: ToolDefinition = {
  name: 'create_activity',
  description:
    'Log a new activity (note, call, email, meeting, or task) against a contact, company, or deal.',
  category: 'write',
  parameters: {
    type: {
      type: 'string',
      description: 'The kind of activity to log.',
      required: true,
      enum: ['NOTE', 'CALL', 'EMAIL', 'MEETING', 'TASK'],
    },
    title: {
      type: 'string',
      description: 'Short title for the activity.',
      required: true,
    },
    body: {
      type: 'string',
      description: 'Activity body/notes, markdown supported.',
      required: false,
    },
    contactId: {
      type: 'string',
      description: 'Contact this activity relates to.',
      required: false,
    },
    companyId: {
      type: 'string',
      description: 'Company this activity relates to.',
      required: false,
    },
    dealId: {
      type: 'string',
      description: 'Deal this activity relates to.',
      required: false,
    },
  },
  requiredPermission: 'activity:write',
};
