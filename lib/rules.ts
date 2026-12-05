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

/** One name per line; blank lines dropped, inner spaces collapsed. */
/** One name per field: tidy spacing, drop fields left empty. */
export function cleanNames(list: string[]): string[] {
  return list.map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean);
}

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
};
