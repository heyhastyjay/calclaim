import type http from "node:http";
import { sanitizeStartPayload } from "../analytics/campaigns.js";
import { campaignLandingUrl, type AppConfig } from "../config.js";
import { getOrCreateSession, saveSession } from "../db/session.js";
import {
  applyClaimAction,
  attachCampaign,
  currentClaimView,
  markSessionStart,
} from "../flow/engine.js";
import { renderShareQrPng } from "../bot/share.js";
import { renderNextStepsPdf } from "../nextsteps/pdf.js";
import { storeReportPdf } from "../nextsteps/reportLinks.js";
import { openTodos } from "../nextsteps/model.js";
import {
  claimCookieHeader,
  mintClaimUserId,
  readClaimUserId,
} from "./claimCookie.js";
import { readJsonBody } from "./devAuth.js";

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
  extra?: Record<string, string>,
): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extra,
  });
  res.end(JSON.stringify(body));
}

function viewPayload(
  view: ReturnType<typeof currentClaimView>,
  config: AppConfig,
) {
  const { session, screen, notice } = view;
  const shareUrl = campaignLandingUrl(
    config.publicBaseUrl,
    session.campaignId || "link_share",
  );
  return {
    step: session.step,
    notice,
    chatTurns: session.chatTurns,
    screen: {
      text: screen.text,
      buttons: screen.buttons.map((b) => ({
        label: b.label,
        action: b.action,
        kind: b.kind,
      })),
      input: screen.input ?? null,
    },
    shareUrl,
    canGoBack: (session.undoStack?.length ?? 0) > 0,
    hasGuide: openTodos(session).length > 0,
  };
}

export function resolveClaimUser(
  req: http.IncomingMessage,
  config: AppConfig,
): { userId: string; setCookie: string | null } {
  const existing = readClaimUserId(req);
  if (existing) return { userId: existing, setCookie: null };
  const userId = mintClaimUserId();
  return {
    userId,
    setCookie: claimCookieHeader(
      userId,
      config.publicBaseUrl.startsWith("https://"),
    ),
  };
}

export async function handleClaimApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
  url: URL,
  config: AppConfig,
): Promise<boolean> {
  if (!pathname.startsWith("/api/claim")) return false;

  const ident = resolveClaimUser(req, config);
  const extraHeaders: Record<string, string> = {};
  if (ident.setCookie) extraHeaders["Set-Cookie"] = ident.setCookie;

  const session = getOrCreateSession(ident.userId);
  const campaignRaw =
    url.searchParams.get("c") ?? url.searchParams.get("campaign");
  const campaignId = campaignRaw ? sanitizeStartPayload(campaignRaw) : null;
  attachCampaign(session, campaignId);

  if (session.chatTurns.length === 0) {
    markSessionStart(session);
    currentClaimView(session);
    saveSession(session);
  }

  if (pathname === "/api/claim/state" && req.method === "GET") {
    const view = currentClaimView(session);
    saveSession(view.session);
    sendJson(res, 200, viewPayload(view, config), extraHeaders);
    return true;
  }

  if (pathname === "/api/claim/action" && req.method === "POST") {
    const body = (await readJsonBody(req, 16_384)) as {
      action?: unknown;
      text?: unknown;
      lat?: unknown;
      lng?: unknown;
    };
    const action = typeof body.action === "string" ? body.action : "";
    if (!action) {
      sendJson(res, 400, { error: "Missing action" }, extraHeaders);
      return true;
    }
    const extra = {
      text: typeof body.text === "string" ? body.text : undefined,
      lat: typeof body.lat === "number" ? body.lat : undefined,
      lng: typeof body.lng === "number" ? body.lng : undefined,
    };
    const view = await applyClaimAction(session, action, extra);
    sendJson(res, 200, viewPayload(view, config), extraHeaders);
    return true;
  }

  if (pathname === "/api/claim/guide" && req.method === "GET") {
    const qrUrl = campaignLandingUrl(
      config.publicBaseUrl,
      session.campaignId || "qr_website",
    );
    const arrivalQrPng = await renderShareQrPng(qrUrl);
    const pdf = await renderNextStepsPdf(session, {
      arrivalQrPng,
      arrivalCampaignId: session.campaignId,
    });
    const token = storeReportPdf(pdf);
    sendJson(
      res,
      200,
      { url: `/report/${token}`, shareUrl: `/report/${token}/share` },
      extraHeaders,
    );
    return true;
  }

  sendJson(res, 404, { error: "Not found" }, extraHeaders);
  return true;
}
