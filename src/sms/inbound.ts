import type http from "node:http";
import { listSessionsByPhone, saveSession } from "../db/session.js";
import { toE164Us } from "./phone.js";

function sendTwiml(res: http.ServerResponse, message?: string): void {
  const inner = message
    ? `<Message>${escapeXml(message)}</Message>`
    : "";
  res.writeHead(200, { "Content-Type": "text/xml; charset=utf-8" });
  res.end(
    `<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`,
  );
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function readFormBody(req: http.IncomingMessage): Promise<URLSearchParams> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}

function commandOf(body: string): "stop" | "start" | null {
  const t = body.trim().toUpperCase();
  if (t === "STOP" || t === "STOPALL" || t === "UNSUBSCRIBE" || t === "CANCEL" || t === "END" || t === "QUIT") {
    return "stop";
  }
  if (t === "START" || t === "YES" || t === "UNSTOP") {
    return "start";
  }
  return null;
}

/** Twilio (or local test) inbound SMS: STOP pauses, START resumes. */
export async function handleSmsInbound(
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  const params = await readFormBody(req);
  const from = toE164Us(params.get("From") ?? "");
  const cmd = commandOf(params.get("Body") ?? "");
  if (!from || !cmd) {
    sendTwiml(res);
    return;
  }
  const sessions = listSessionsByPhone(from);
  for (const session of sessions) {
    session.remindersStopped = cmd === "stop";
    saveSession(session);
  }
  sendTwiml(
    res,
    cmd === "stop"
      ? "CalClaim texts paused. Reply START to resume."
      : "CalClaim texts resumed. Reply STOP to pause.",
  );
}
