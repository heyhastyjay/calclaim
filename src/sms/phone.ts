/** Normalize a US phone number to E.164 (+1XXXXXXXXXX) or null if invalid. */
export function toE164Us(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  let ten = digits;
  if (digits.length === 11 && digits.startsWith("1")) ten = digits.slice(1);
  if (ten.length !== 10) return null;
  if (ten[0] === "0" || ten[0] === "1") return null;
  return `+1${ten}`;
}

export function formatUsPhone(e164: string): string {
  const d = e164.replace(/\D/g, "").slice(-10);
  if (d.length !== 10) return e164;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
