import cron from "node-cron";
import {
  getOrCreateSession,
  listReopenNotifySessions,
  saveSession,
} from "../db/session.js";
import { getProgram, loadPrograms } from "../library/load.js";
import {
  isHeldFromOffer,
  isOpenNow,
  programAvailability,
} from "../library/requirements.js";
import { buildQueue } from "../queue/ranker.js";
import { sendSms } from "../sms/send.js";
import {
  listAvailabilitySnaps,
  upsertAvailabilitySnap,
} from "./db.js";

function wasHeld(status: string): boolean {
  return status === "paused" || status === "closed";
}

export function startReopenNotifyCron(tz: string, publicBaseUrl: string): void {
  cron.schedule(
    "0 8 * * *",
    async () => {
      try {
        await runReopenNotifyPass(publicBaseUrl);
      } catch (err) {
        console.error("Reopen notify cron failed:", err);
      }
    },
    { timezone: tz },
  );
  console.log(`Reopen-notify cron scheduled daily 08:00 ${tz}`);
}

export async function runReopenNotifyPass(publicBaseUrl: string): Promise<{
  reopened: string[];
  messaged: number;
}> {
  const prior = new Map(
    listAvailabilitySnaps().map((r) => [r.programId, r.status]),
  );
  const reopened: string[] = [];

  for (const program of loadPrograms()) {
    const status = programAvailability(program).status;
    const prev = prior.get(program.id);
    upsertAvailabilitySnap(program.id, status);
    if (prev == null) continue;
    if (wasHeld(prev) && isOpenNow(status) && !isHeldFromOffer(status)) {
      reopened.push(program.id);
    }
  }

  if (!reopened.length) return { reopened, messaged: 0 };

  const link = `${publicBaseUrl.replace(/\/$/, "")}/claim`;
  let messaged = 0;
  for (const session of listReopenNotifySessions()) {
    if (!session.phoneE164 || !session.smsOptIn || session.remindersStopped) {
      continue;
    }
    const openEligible = new Set(
      buildQueue(session, {
        immigrationStatus: session.savedImmigrationStatus,
      }),
    );

    const hits = reopened.filter(
      (id) =>
        session.reopenWatchProgramIds.includes(id) && openEligible.has(id),
    );
    if (!hits.length) continue;

    const names = hits.map((id) => getProgram(id)?.name ?? id);
    const links = hits
      .map((id) => {
        const p = getProgram(id);
        return p ? `${p.name}: ${p.applyUrl}` : null;
      })
      .filter((x): x is string => Boolean(x));

    const text = [
      "Good news – a program you may qualify for is open again:",
      ...names.map((n) => `• ${n}`),
      "",
      ...links,
      "",
      `Open CalClaim: ${link}`,
      "",
      "Reply STOP to pause these texts.",
    ].join("\n");

    try {
      await sendSms(session.phoneE164, text);
      messaged += 1;
      const live = getOrCreateSession(session.userId);
      live.reopenWatchProgramIds = live.reopenWatchProgramIds.filter(
        (id) => !hits.includes(id),
      );
      saveSession(live);
    } catch (err) {
      console.error(`Reopen notify failed for ${session.userId}:`, err);
    }
  }

  return { reopened, messaged };
}
