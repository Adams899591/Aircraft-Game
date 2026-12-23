// | File | Responsibility |
// |---|---|
// | email-jobs.ts | Background jobs and email retries |
// | scheduled-jobs.ts | One-time scheduled tasks |
// | recurring-tasks.ts | Repeated scheduled tasks |

// Note: this Register all your inngest functions on @lib/inngest/function
// Note: Adding more Recurring task on @/lib/inngest/functions/recurring-tasks their function need to be register here also 
import { serve } from "inngest/next";

import { inngest } from "@/lib/inngest/client";

import { sendEmailJob } from "@/lib/inngest/functions/email-jobs";

import { scheduledEmailJob } from "@/lib/inngest/functions/scheduled-jobs";

import { dailyTask, morningReport} from "@/lib/inngest/functions/recurring-tasks";

// Add more function by importing them 


export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    sendEmailJob,
    scheduledEmailJob,
    dailyTask,
    morningReport,
    // Register the imported function here
  ],
});