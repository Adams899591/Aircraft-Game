import { inngest } from "@/lib/inngest/client";
import { sendMail } from "@/lib/mailer";

export const sendEmailJob = inngest.createFunction(
  {
    id: "send-email-job",
    retries: 5,
    triggers: [{ event: "app/email.send" }], // runs when this event is sent
  },
  async ({ event, step }) => {
    const { email, subject, html } = event.data as {
      email: string;
      subject: string;
      html: string;
    };

    const result = await step.run("send-email", async () => {
      const res = await sendMail({ to: email, subject, html });

      // throw so Inngest knows it failed and retries
      if (!res.success) {
        throw new Error(
          `Email failed: ${res.error instanceof Error ? res.error.message : String(res.error)}`
        );
      }
      return { messageId: res.info?.messageId };
    });

    return { success: true, result };
  }
);


// Note:  you can test this function by sending an event to it, for example in a route or in a script, like this:
// await fetch("/api/send-email", {
//   method: "POST",
//   headers: {
//     "Content-Type": "application/json",
//   },
//   body: JSON.stringify({
//     email: e.target.email.value, // Use the email from the form input
//     // email: "usmanadams551@gmail.com", // Use the email from the form input
//     subject: "Welcome",
//     html: "<h1>Welcome! Login user</h1>",
//   }),
// });