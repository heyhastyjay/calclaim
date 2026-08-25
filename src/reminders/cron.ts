import cron from "node-cron";
import {
  getOrCreateSession,
  listIncompleteInactiveSessions,
  listReminderSessions,
  saveSession,
} from "../db/session.js";
import { closestDeadline, openTodos } from "../nextsteps/model.js";
import type { NextStepsItem, SessionState } from "../library/types.js";
import { formatDisplayDate } from "../lib/dates.js";
import { sendSms } from "../sms/send.js";

function todayYmd(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function daysUntil(dateYmd: string, tz: string): number {
  const today = todayYmd(tz);
  const t0 = Date.parse(`${today}T12:00:00`);
  const t1 = Date.parse(`${dateYmd}T12:00:00`);
  return Math.round((t1 - t0) / (24 * 60 * 60 * 1000));
}

function formatItem(item: NextStepsItem): string {
  return `${item.programName}: ${item.action}\n${item.link}`;
}

function canText(session: SessionState): boolean {
  return Boolean(session.phoneE164 && session.smsOptIn && !session.remindersStopped);
}

function smsEligible(session: SessionState): boolean {
  return canText(session) && session.remindersEnabled;
}

async function textUser(session: SessionState, body: string): Promise<void> {
  if (!canText(session) || !session.phoneE164) return;
  try {
    await sendSms(session.phoneE164, body);
  } catch (err) {
    console.error(`Reminder SMS failed for ${session.userId}:`, err);
  }
}

const INACTIVITY_NUDGE_TEXT =
  "Hundreds of thousands of eligible people never follow through to get paid out the benefits they qualify for. Open CalClaim to pick up where you left off.";

export async function runInactivityNudgePass(
  publicBaseUrl: string,
): Promise<number> {
  const sessions = listIncompleteInactiveSessions().filter(canText);
  let messaged = 0;
  const link = `${publicBaseUrl.replace(/\/$/, "")}/claim`;

  for (const session of sessions) {
    await textUser(
      session,
      `${INACTIVITY_NUDGE_TEXT}\n${link}\n\nReply STOP to pause texts.`,
    );
    const live = getOrCreateSession(session.userId);
    saveSession(live);
    messaged += 1;
  }

  return messaged;
}

export function startReminderCron(tz: string, publicBaseUrl: string): void {
  cron.schedule(
    "0 12 * * *",
    async () => {
      const sessions = listReminderSessions().filter(smsEligible);
      const today = todayYmd(tz);
      const weekday = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        weekday: "short",
      }).format(new Date());
      const link = `${publicBaseUrl.replace(/\/$/, "")}/claim`;

      for (const session of sessions) {
        const open = openTodos(session);
        const dated = open.filter((i) => i.deadlineDate);
        const messages: string[] = [];

        for (const item of dated) {
          const d = daysUntil(item.deadlineDate!, tz);
          if (d === 3) messages.push(`Due in 3 days: ${formatItem(item)}`);
          else if (d === 1) messages.push(`Due tomorrow: ${formatItem(item)}`);
        }

        if (weekday === "Tue") {
          const closest = closestDeadline(session);
          if (closest?.deadlineDate) {
            const d = daysUntil(closest.deadlineDate, tz);
            if (d !== 3 && d !== 1) {
              messages.push(
                `Tuesday check-in – closest deadline:\n${formatItem(closest)}\nDeadline: ${closest.deadlineLabel} (${formatDisplayDate(closest.deadlineDate)})`,
              );
            }
          }
        }

        if (messages.length) {
          await textUser(
            session,
            `${messages.join("\n\n")}\n\nOpen your guide: ${link}\nReply STOP to pause texts.`,
          );
        }
      }

      const nudged = await runInactivityNudgePass(publicBaseUrl);
      console.log(
        `Reminders scanned ${sessions.length} sessions on ${today} (${weekday}); inactivity nudges sent ${nudged}`,
      );
    },
    { timezone: tz },
  );

  console.log(`Reminder cron armed (daily 12:00 ${tz})`);
}
