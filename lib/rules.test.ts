import { expect, test } from "bun:test";
import { cleanNames, hasDuplicate, isEmail, maskEmail, normalizePhone, parseTicket, showTicket } from "./rules";

test("normalizePhone", () => {
  expect(normalizePhone("0812-3456 7890")).toBe("081234567890");
  expect(normalizePhone("+62 812 3456 7890")).toBe("081234567890");
  expect(normalizePhone("6281234567890")).toBe("081234567890");
  expect(normalizePhone("81234567890")).toBe("081234567890");
  expect(normalizePhone("0212345678")).toBeNull(); // landline
  expect(normalizePhone("0812")).toBeNull();
  expect(normalizePhone("08123456789012345")).toBeNull();
  expect(normalizePhone("abc")).toBeNull();
});

test("cleanNames", () => {
  expect(cleanNames(["  Budi   Santoso ", "", "  ", " Maria"])).toEqual(["Budi Santoso", "Maria"]);
  expect(cleanNames([""])).toEqual([]);
});

test("isEmail", () => {
  for (const ok of ["budi@email.com", "b.santoso+natal@gbi-scc.co.id", "A@B.CO"]) expect(isEmail(ok)).toBe(true);
  for (const bad of ["a@b.c", "a@b", "a b@c.com", "@c.com", "a@-b.com", "a@b..com", ""]) expect(isEmail(bad)).toBe(false);
});

test("maskEmail", () => {
  expect(maskEmail("budi@email.com")).toBe("b***@e***.com");
  expect(maskEmail("x@contoh.id")).toBe("***@c***.id"); // a short name is never shown whole
  expect(maskEmail("ab@gmail.co.id")).toBe("***@g***.id");
});

test("hasDuplicate", () => {
  expect(hasDuplicate(["Budi", "budi"])).toBe(true);
  expect(hasDuplicate(["Budi", "Budi Santoso"])).toBe(false);
});

test("ticket codes", () => {
  expect(parseTicket("a1b2c-3d4e5")).toBe("A1B2C3D4E5");
  expect(parseTicket(" A1B2C3D4E5\n")).toBe("A1B2C3D4E5");
  expect(parseTicket("Budi")).toBeNull();
  expect(parseTicket("081234567890")).toBeNull();
  expect(showTicket("A1B2C3D4E5")).toBe("A1B2C-3D4E5");
});
