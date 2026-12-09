import { Inngest } from 'inngest';

export const inngest = new Inngest({
  id: 'placepilot-ai',
  eventKey: process.env.INNGEST_EVENT_KEY || undefined,
});
