import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../config.js";

const OUTBOX = path.join(DATA_DIR, "sms-outbox");

function twilioConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim(),
  );
}

async function sendTwilio(to: string, body: string): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const token = process.env.TWILIO_AUTH_TOKEN!.trim();
  const from = process.env.TWILIO_FROM_NUMBER!.trim();
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
  const params = new URLSearchParams({ To: to, From: from, Body: body });
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Twilio ${res.status}: ${errText.slice(0, 400)}`);
  }
}

function writeOutbox(to: string, body: string): void {
  fs.mkdirSync(OUTBOX, { recursive: true });
  const file = path.join(OUTBOX, `${Date.now()}-${to.replace(/\W/g, "")}.txt`);
  fs.writeFileSync(file, `To: ${to}\n\n${body}\n`, "utf8");
  console.log(`[sms-outbox] wrote ${file}`);
}

/** Send an SMS via Twilio, or write to data/sms-outbox when credentials are unset. */
export async function sendSms(to: string, body: string): Promise<void> {
  if (!to.startsWith("+")) {
    console.warn(`[sms] skip non-E.164 number: ${to}`);
    return;
  }
  if (!twilioConfigured()) {
    writeOutbox(to, body);
    return;
  }
  try {
    await sendTwilio(to, body);
  } catch (err) {
    console.error(`[sms] Twilio send failed for ${to}:`, err);
    writeOutbox(to, body);
  }
}
