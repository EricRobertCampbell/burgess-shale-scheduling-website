import { env } from "./env.js";

export async function sendMail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  if (!env.resendApiKey) {
    console.log(`[mail] to=${input.to} subject=${input.subject}\n${input.text}\n`);
    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.mailFrom,
      to: [input.to],
      subject: input.subject,
      text: input.text,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Failed to send mail: ${response.status} ${body}`);
  }
}
