import { randomUUID } from "node:crypto";
import {
  applyAction,
  previewScreen,
  type ReviewButton,
  type ReviewScreen,
} from "../dev/treeReview.js";
import { canNavBack, popUndoFrame, pushUndoFrame } from "../bot/navBack.js";
import type { ChatTurn, SessionState } from "../library/types.js";
import { emptySession, saveSession, deleteSession } from "../db/session.js";
import { clearImmigrationAnswer } from "../queue/immigrationMemory.js";
import { trackFunnel } from "../analytics/funnel.js";
import { trackExperienceScreen } from "../analytics/screens.js";
import { recordReferralFromBotStart } from "../analytics/peerShare.js";
import { eraseUserQc } from "../qc/responses.js";
import { eraseUserFeedbackTodos } from "../feedback/todos.js";

const SKIP_UNDO = new Set([
  "nav:back",
  "help:show",
  "erase:yes",
  "erase:no",
  "opt:share",
  "idle:share",
  "idle:guide",
]);

function isToggle(action: string): boolean {
  return action.includes(":toggle:");
}

function pushTurn(session: SessionState, role: ChatTurn["role"], text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  const last = session.chatTurns[session.chatTurns.length - 1];
  if (last && last.role === role && last.text === trimmed) return;
  session.chatTurns.push({
    id: randomUUID(),
    role,
    text: trimmed,
    at: new Date().toISOString(),
  });
  if (session.chatTurns.length > 240) {
    session.chatTurns = session.chatTurns.slice(-200);
  }
}

function labelForAction(screen: ReviewScreen, action: string): string {
  const hit = screen.buttons.find((b) => b.action === action);
  if (hit?.label) return hit.label.replace(/^✓\s*/, "");
  if (action.startsWith("smsphone:")) return action.slice("smsphone:".length).trim();
  if (action.startsWith("hh:") && action !== "hh:more") return action.slice(3);
  if (action.startsWith("zip:")) return action.slice(4);
  if (action.startsWith("disasterzip:")) return action.slice("disasterzip:".length);
  if (action.startsWith("shutoffaddr:")) return action.slice("shutoffaddr:".length);
  return action;
}

const HELP_TEXT = `CalClaim asks one question at a time and builds an Application Guide you can download.

• Back undoes your last answer
• Erase deletes your answers and this chat from our records
• If you opted into texts, reply STOP to pause them

Privacy policy: /impact#privacy`;

export interface ClaimView {
  session: SessionState;
  screen: ReviewScreen;
  notice: string | null;
}

export function currentClaimView(session: SessionState): ClaimView {
  const screen = previewScreen(session, canNavBack(session));
  if (session.chatTurns.length === 0) {
    pushTurn(session, "bot", screen.text);
  }
  return { session, screen, notice: null };
}

export async function applyClaimAction(
  session: SessionState,
  action: string,
  extra?: { text?: string; lat?: number; lng?: number },
): Promise<ClaimView> {
  let data = action.trim();
  const before = previewScreen(session, canNavBack(session));

  if (extra?.text && before.input) {
    data = `${before.input.actionPrefix}${extra.text.trim()}`;
  }
  if (extra?.lat != null && extra?.lng != null) {
    data = `shutoffloc:${extra.lat},${extra.lng}`;
  }

  if (data === "help:show") {
    pushTurn(session, "user", "Help");
    pushTurn(session, "bot", HELP_TEXT);
    saveSession(session);
    return { session, screen: previewScreen(session, canNavBack(session)), notice: null };
  }

  if (data === "erase:yes") {
    const uid = session.userId;
    const campaignId = session.campaignId;
    clearImmigrationAnswer(uid);
    eraseUserQc(uid);
    eraseUserFeedbackTodos(uid);
    deleteSession(uid);
    const fresh = emptySession(uid);
    fresh.campaignId = campaignId;
    pushTurn(fresh, "bot", previewScreen(fresh, false).text);
    saveSession(fresh);
    return {
      session: fresh,
      screen: previewScreen(fresh, false),
      notice: "Your answers were deleted.",
    };
  }

  if (data === "nav:back") {
    pushTurn(session, "user", "Back");
    popUndoFrame(session);
    const screen = previewScreen(session, canNavBack(session));
    pushTurn(session, "bot", screen.text);
    saveSession(session);
    return { session, screen, notice: null };
  }

  if (!SKIP_UNDO.has(data) && !isToggle(data) && data !== "opt:share") {
    pushUndoFrame(session);
  }

  pushTurn(session, "user", labelForAction(before, data));

  if (data === "opt:start") {
    trackFunnel("started", session.userId, { campaignId: session.campaignId });
  }

  const result = await applyAction(session, data);
  const screen = previewScreen(session, canNavBack(session));
  if (result.notice) pushTurn(session, "bot", result.notice);
  pushTurn(session, "bot", screen.text);
  try {
    trackExperienceScreen(session);
  } catch {
    /* analytics must not break the chat */
  }
  saveSession(session);
  return { session, screen, notice: result.notice };
}

export function attachCampaign(session: SessionState, campaignId: string | null): void {
  if (!campaignId) return;
  if (!session.campaignId) session.campaignId = campaignId;
}

export function markSessionStart(session: SessionState): void {
  trackFunnel("bot_start", session.userId, { campaignId: session.campaignId });
  recordReferralFromBotStart({
    recipientUserId: session.userId,
    campaignId: session.campaignId,
  });
}

export function claimButtonsForClient(buttons: ReviewButton[]): ReviewButton[] {
  return buttons.filter((b) => b.kind !== "url" || Boolean(b.action));
}
