import { serve } from 'inngest/next';
import { inngest } from '@placepilot/backend/jobs/inngest';
import { inngestFunctions } from '@placepilot/backend/jobs/functions';

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: inngestFunctions,
});
