"use server";
import {
  normalizeContactFormData,
  validateContactData,
  type ContactState,
} from "../../lib/contact/contact-validation";
import { allowContact } from "../../services/contact/contact-rate-limit";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import sendContactMessage from "../../services/contact/sendMessage";
const limited: ContactState = {
  ok: false,
  message: "Please wait a little before sending another message.",
};
const hashed = (value: string) =>
  createHash("sha256").update(value).digest("hex");
/** More than one address allows: whole offices and phone networks share one. */
const perVisitor = 10;

export async function submitContact(
  _previous: ContactState,
  formData: FormData
): Promise<ContactState> {
  if (formData.get("website"))
    return {
      ok: false,
      message: "Your message could not be sent. Please try again.",
    };
  const data = normalizeContactFormData(formData);
  const error = validateContactData(data);
  if (error) return { ok: false, message: error };
  // Netlify writes the first header itself, so a visitor cannot make it up.
  // Without this, new email addresses would use up everybody's messages.
  const from = await headers();
  const ip = from.get("x-nf-client-connection-ip") ?? from.get("x-real-ip");
  if (ip && !allowContact(hashed(`ip ${ip}`), Date.now(), perVisitor))
    return limited;
  if (!allowContact(hashed(data.email.toLowerCase()))) return limited;
  try {
    if ((await sendContactMessage(data)) === "limited") return limited;
    return {
      ok: true,
      message: "Message sent. Thanks for reaching out — I’ll get back to you.",
    };
  } catch {
    return {
      ok: false,
      message:
        "Your message could not be delivered. Please try again or reach me on LinkedIn.",
    };
  }
}
