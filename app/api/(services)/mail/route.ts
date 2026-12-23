
//  Note: this is the normal email function u can call with out the use of inngest 

import { sendMail } from "@/lib/mailer"; // Import your mailer

export async function POST(request: Request) {
  // Call it just like you would in Laravel
  const result = await sendMail({
    to: "usmanadams530@gmail.com",
    subject: "Welcome to My App",
    html: "<h1>Thanks for signing up!</h1>",
  });

  if (!result.success) {
    return Response.json({ error: "Failed to send email" }, { status: 500 });
  }

  return Response.json({ success: true, message: "Email sent successfully!" });
}



// Note: this is how request should be sent to this route 
 // const response = await axios.post("/api/mail");