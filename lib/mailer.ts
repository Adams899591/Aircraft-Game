import nodemailer from 'nodemailer';

// 1. Configure the transporter using your .env credentials (just like Laravel config/mail.php)
const port = Number(process.env.SMTP_PORT) || 1025;

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "127.0.0.1",
  port,
  secure: port === 465,   // encrypted only on 465, never on 1025
  // login only when a username is set (Mailpit needs none)
  auth: process.env.SMTP_USER
    ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    : undefined,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
});

// 2. A simple helper function to send mail (like Laravel's Mail::to()->send())
export async function sendMail({ to, subject, html }: any ) {
  try {
    const info = await transporter.sendMail({
      from: process.env.MAIL_FROM || '"My App" <no-reply@myapp.test>',
      to,
      subject,
      html,
    });
    return { success: true, info };
  } catch (error) {
    console.error("Email error:", error);
    return { success: false, error };
  }
}
