import { serve } from 'inngest/next';
import { inngest } from '@/jobs/inngest';
import { inngestFunctions } from '@/jobs/functions';

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: inngestFunctions,
});
