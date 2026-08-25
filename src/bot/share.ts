import QRCode from "qrcode";
import { campaignLandingUrl, type AppConfig } from "../config.js";

/** Tracked landings for peer shares from Help → Share. */
export {
  SHARE_LINK_CAMPAIGN,
  SHARE_QR_CAMPAIGN,
} from "../analytics/peerShare.js";

const SHARE_BLURB =
  "Find California benefits help with CalClaim – food, health, phone, energy bill programs, and more.";

/** Caption on the peer-share QR: in-person scan or copy the draft below. */
export const SHARE_QR_CAPTION =
  "Show this QR code to a friend.\n\nOr copy the draft message below.";

export function shareTargetUrl(
  config: AppConfig,
  campaignId: string,
): string {
  return campaignLandingUrl(config.publicBaseUrl, campaignId);
}

export function shareBlurb(): string {
  return SHARE_BLURB;
}

export function buildShareMenuText(linkUrl: string): string {
  return `Share CalClaim with someone who might need benefits help.

Link (copy it, text it, or email it):
${linkUrl}`;
}

/** Sample message a user can copy or forward to someone they know. */
export function buildShareForwardText(linkUrl: string): string {
  return `Hey, I found this free tool that helps with California benefits for food, health, phone, and energy bills. It builds a personalized application guide so applying is easier.

Worth checking out:
${linkUrl}`;
}

export async function renderShareQrPng(targetUrl: string): Promise<Buffer> {
  return QRCode.toBuffer(targetUrl, {
    type: "png",
    width: 512,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#0b3d2e", light: "#ffffff" },
  });
}
