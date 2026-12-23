// Note this is the api route to use if u want to put your email or any services on inngest scheduled background jobs

import { NextResponse } from "next/server";
import { inngest } from "@/lib/inngest/client";

export async function POST(request: Request) {
  const { email, subject, html, sendAt } = await request.json();

  // basic checks so a bad request doesn't create a broken job
  if (!email || !subject || !html || !sendAt) {
    return NextResponse.json({ error: "email, subject, html and sendAt are required" }, { status: 400 });
  }

  const when = new Date(sendAt);
  if (isNaN(when.getTime())) {
    return NextResponse.json({ error: "sendAt is not a valid date" }, { status: 400 });
  }
  if (when.getTime() <= Date.now()) {
    return NextResponse.json({ error: "sendAt must be in the future" }, { status: 400 });
  }

  await inngest.send({
    name: "app/email.scheduled", // must match the trigger in scheduled-jobs.ts
    data: { email, subject, html, sendAt: when.toISOString() },
  });

  return NextResponse.json({ success: true, willSendAt: when.toISOString() });
}




// Note: this is how request should be sent to this route 
       
// // send an email 2 minutes from now (good for testing)
// const sendAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();

// await fetch("/api/inngest/schedule-email", {
//   method: "POST",
//   headers: { "Content-Type": "application/json" },
//   body: JSON.stringify({
//     email: "usmanadams551@gmail.com",
//     subject: "Reminder",
//     html: "<h1>This was scheduled</h1>",
//     sendAt,
//   }),
// });