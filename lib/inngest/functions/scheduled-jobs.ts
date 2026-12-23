// import { inngest } from "../client";
// import { sendMail } from "@/lib/mailer";

// export const scheduledEmailJob = inngest.createFunction(
//   {
//     id: "scheduled-email-job",
//     retries: 3,
//   },
//   {
//     event: "app/email.schedule",
//   },
//   async ({ event, step }) => {

//     // Wait until the scheduled date
//     await step.sleepUntil(
//       "wait-until-scheduled-time",
//       event.data.scheduledAt
//     );

//     // Send the email
//     await step.run("send-scheduled-email", async () => {
//       return await sendMail({
//         to: event.data.email,
//         subject: event.data.subject,
//         html: event.data.html,
//       });
//     });

//     return { success: true };
//   }
// );


import { inngest } from "@/lib/inngest/client";
import { sendMail } from "@/lib/mailer";

export const scheduledEmailJob = inngest.createFunction(
  {
    id: "scheduled-email-job",
    retries: 5,
    triggers: [{ event: "app/email.scheduled" }], // use your own event name here
  },
  async ({ event, step }) => {
    const { email, subject, html, sendAt } = event.data as {
      email: string;
      subject: string;
      html: string;
      sendAt: string; // a date such as "2026-12-01T09:00:00Z"
    };

    // wait until the chosen time
    await step.sleepUntil("wait-until-send-time", new Date(sendAt));

    await step.run("send-scheduled-email", async () => {
      const res = await sendMail({ to: email, subject, html });
      if (!res.success) {
        throw new Error(
          `Email failed: ${res.error instanceof Error ? res.error.message : String(res.error)}`
        );
      }
      return { messageId: res.info?.messageId };
    });

    return { success: true };
  }
);



// Note:  you can test this function by sending an event to it, for example in a route or in a script, like this:
// await inngest.send({
//   name: "app/email.scheduled",
//   data: { email: "a@b.com", subject: "Reminder", html: "<p>Hi</p>", sendAt: "2026-12-01T09:00:00Z" },
// });