// Note this is the api route to use if u want to put your email on inngest background jobs

import { NextResponse } from "next/server";
import { inngest } from "@/lib/inngest/client";

export async function POST(request: Request) {
  const data = await request.json();

  await inngest.send({
    name: "app/email.send",
    data,
  });

  return NextResponse.json({ success: true });
}



// Note: this is how request should be sent to this route 
                                       
// await fetch("/api/inngest/send-email", {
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