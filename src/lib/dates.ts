/**
 * Turn ISO `YYYY-MM-DD` into short US `M/D/YY` for user-facing copy.
 * Leaves non-ISO strings unchanged. Storage stays ISO.
 */
export function formatDisplayDate(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return ymd;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const yy = String(year % 100).padStart(2, "0");
  return `${month}/${day}/${yy}`;
}
