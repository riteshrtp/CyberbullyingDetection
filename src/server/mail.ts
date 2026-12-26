import { createTransport } from "nodemailer";
import { env } from "./env";

export async function sendMail(message: { to: string; subject: string; text: string }) {
  if (env.SMTP_URL) {
    await createTransport(env.SMTP_URL).sendMail({ from: env.MAIL_FROM, ...message });
  } else if (env.NODE_ENV === "production") {
    console.error("A message could not be sent because SMTP_URL is not set.");
  } else {
    console.log(`\n── Email to ${message.to}: ${message.subject}\n${message.text}\n──\n`);
  }
}
