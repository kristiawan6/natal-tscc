// Shared by the website and the API, so both validate the same way.

export const MAX_NAMES = 4;

/** Same check in the browser and the API, so the confirm pop-up never leads to a server-side rejection. */
export const isEmail = (v: string) =>
  v.length <= 254 && /^[a-z0-9._%+'-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i.test(v);

/** "0812-3456 7890", "+62 812...", "62812...", "812..." -> "081234567890". null if not an Indonesian mobile number. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/[\s\-().]/g, "").replace(/^\+/, "");
  if (d.startsWith("62")) d = "0" + d.slice(2);
  else if (d.startsWith("8")) d = "0" + d;
  return /^08\d{8,11}$/.test(d) ? d : null;
}

/** One name per field: tidy spacing, drop fields left empty. */
export function cleanNames(list: string[]): string[] {
  return list.map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean);
}

/** Two of the same name (any case) in one registration: the usher ticks people by name, so each must differ. */
export const hasDuplicate = (names: string[]) => new Set(names.map((n) => n.toLowerCase())).size < names.length;
export const DUPLICATE = "Ada nama jemaat yang sama. Bedakan, misalnya dengan nama lengkap.";

/**
 * "budi.santoso@gmail.com" -> "b***@g***.com". Lookups by phone only show this, and the email is the key to edit or
 * cancel, so it gives a hint and never the address: one letter each side (none for a 1-2 letter name), TLD kept.
 */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  const dot = domain.lastIndexOf(".");
  return `${user.length > 2 ? user[0] : ""}***@${domain[0]}***${dot > 0 ? domain.slice(dot) : ""}`;
}

export type Service = { id: number; name: string; time: string; capacity: number; remaining: number };

export type Registration = {
  phone: string;
  email: string; // masked unless it was just submitted
  names: string[];
  service: { id: number; name: string; time: string };
  ticket?: string; // code in the QR; only with the full email (after registering, or once the email was checked)
};

/** "a1b2c3d4e5", "A1B2C-3D4E5" or a scanned QR -> "A1B2C3D4E5"; null if it isn't a ticket code. */
export function parseTicket(raw: string): string | null {
  const t = raw.toUpperCase().replace(/[^0-9A-F]/g, "");
  return t.length === 10 ? t : null;
}

/** "A1B2C3D4E5" -> "A1B2C-3D4E5", easier to read out and type. */
export const showTicket = (t: string) => `${t.slice(0, 5)}-${t.slice(5)}`;
