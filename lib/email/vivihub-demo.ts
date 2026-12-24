import { Resend } from "resend";

export type VivihubDemoRequest = {
  name: string;
  facility: string;
  email: string;
  phone: string;
  role: string;
  count: string;
  note: string;
};

const unquote = (value: string) => value.replace(/^"|"$/g, "");

/** Sent from the verified Rapid Studios address, shown as the ViviHub website. */
function sender(): string {
  const configured = unquote(process.env.EMAIL_FROM ?? "noreply@mail.rapidstudios.dev");
  const address = configured.match(/<([^>]+)>/)?.[1] ?? configured;
  return `ViviHub website <${address}>`;
}

/** Only the live site writes to ViviHub. Previews and local runs go to Rapid Studios. */
function recipient(): string {
  if (process.env.VERCEL_ENV === "production") return process.env.VIVIHUB_DEMO_NOTIFY ?? "info@myvivihub.com";
  return process.env.EMAIL_NOTIFY ?? "hello@rapidstudios.dev";
}

/** True only when the email provider accepted the message. Never logs what was submitted. */
export async function sendVivihubDemoRequest(demo: VivihubDemoRequest): Promise<boolean> {
  const text = [
    "Someone asked for a demo on the ViviHub website.",
    "",
    `Name: ${demo.name}`,
    `Facility: ${demo.facility}`,
    `Email: ${demo.email}`,
    `Phone: ${demo.phone || "not given"}`,
    `Role: ${demo.role || "not given"}`,
    `Facilities: ${demo.count || "not given"}`,
    "",
    "Anything we should know:",
    demo.note || "Nothing added.",
    "",
    "Reply to this email to write back to them."
  ].join("\n");

  try {
    const { data, error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: sender(),
      to: recipient(),
      replyTo: demo.email,
      subject: `Demo request: ${demo.facility}`,
      text
    });
    if (error || !data?.id) {
      console.error("[vivihub-demo] The request email was not accepted.");
      return false;
    }
    return true;
  } catch {
    console.error("[vivihub-demo] Sending the request email failed.");
    return false;
  }
}
