// | File | Responsibility |
// |---|---|
// | email-jobs.ts | Background jobs and email retries |
// | scheduled-jobs.ts | One-time scheduled tasks |
// | recurring-tasks.ts | Repeated scheduled tasks |


import { Inngest } from "inngest";

export const inngest = new Inngest({
  id: "my-nextjs-app",          // Note: this should be change to the your app name
});