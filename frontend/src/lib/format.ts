export const TIME_ZONE = "Asia/Colombo";

const moneyFmt = new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyFmt = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 2 });
const compactFmt = new Intl.NumberFormat("en-LK", { notation: "compact", maximumFractionDigits: 1 });

type Num = string | number | null | undefined;

/** Display-only formatting. Financial values are always calculated by the backend. */
export function money(v: Num, withCurrency = false): string {
  const n = Number(v ?? 0);
  const s = moneyFmt.format(Number.isFinite(n) ? n : 0);
  return withCurrency ? `LKR ${s}` : s;
}

export function moneyCompact(v: Num): string {
  return compactFmt.format(Number(v ?? 0));
}

export function qty(v: Num): string {
  return qtyFmt.format(Number(v ?? 0));
}

export function percent(v: Num): string {
  return `${qtyFmt.format(Number(v ?? 0))}%`;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z)?$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Calendar dates are shown as stored (no time-zone shift); timestamps in Asia/Colombo. */
export function date(v: string | null | undefined): string {
  if (!v) return "—";
  const m = DATE_ONLY.exec(v);
  if (m) return `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function datetime(v: string | null | undefined): string {
  if (!v) return "—";
  if (DATE_ONLY.test(v)) return date(v);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
}

/** Value for <input type="date">. */
export function inputDate(v: string | null | undefined): string {
  if (!v) return "";
  const m = DATE_ONLY.exec(v);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(d);
}

/** Value for <input type="datetime-local"> in Asia/Colombo. */
export function inputDateTime(v: string | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(d);
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? "00";
  return `${p("year")}-${p("month")}-${p("day")}T${p("hour") === "24" ? "00" : p("hour")}:${p("minute")}`;
}

/** Convert a datetime-local value entered in Asia/Colombo (UTC+05:30) to ISO with offset. */
export function colomboDateTime(v: string): string {
  return v ? `${v}:00+05:30` : v;
}

export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
}

export function daysFromToday(days: number): string {
  const d = new Date(`${today()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
