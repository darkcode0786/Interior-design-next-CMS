import nodemailer from "nodemailer";

export function mailAccount() {
  const user = process.env.MAIL_EMAIL?.trim() ?? "";
  const pass = process.env.MAIL_APP_PASSWORD?.replace(/\s/g, "") ?? "";
  return user && pass ? { user, pass } : null;
}

export async function sendMail(to: string, subject: string, text: string) {
  const account = mailAccount();
  if (!account) throw new Error("Mail is not configured.");
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: account,
  });
  await transport.sendMail({ from: account.user, to, subject, text });
}
