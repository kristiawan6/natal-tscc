import Swal from "sweetalert2";
import confetti from "canvas-confetti";
import { btn } from "@/components/ui";

/*
 * Big moments (confirm, success, failure) as SweetAlert2 popups in the site's navy and gold (styles in globals.css).
 * Content is built with DOM nodes and textContent, never an HTML string: names and emails are user input.
 */

const GOLD = "#dcb63c";
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const popup = () =>
  Swal.mixin({
    buttonsStyling: false,
    reverseButtons: true, // cancel left, confirm right; stacked on phones with confirm on top
    ...(reduce() && { showClass: { popup: "", icon: "" }, hideClass: { popup: "" } }),
  });

type Child = Node | string | false | null | undefined;
/** Tiny element builder: strings become text nodes. */
export function el(tag: string, className: string, ...children: Child[]) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children.filter((c): c is Node | string => !!c));
  return node;
}

/** Asks first, then runs `action` with a spinner on the button; resolves to its result, or undefined when declined. */
export async function confirm<T>(o: {
  icon: "question" | "warning";
  title: string;
  body: HTMLElement;
  confirm: string;
  cancel: string;
  danger?: boolean;
  action: () => Promise<T>;
}): Promise<T | undefined> {
  const r = await popup().fire({
    icon: o.icon,
    iconColor: o.danger ? "#f87171" : GOLD,
    title: o.title,
    html: o.body,
    showCancelButton: true,
    confirmButtonText: o.confirm,
    cancelButtonText: o.cancel,
    customClass: { confirmButton: o.danger ? btn.red : btn.gold, cancelButton: btn.quiet },
    showLoaderOnConfirm: true,
    allowOutsideClick: () => !Swal.isLoading(),
    allowEscapeKey: () => !Swal.isLoading(),
    preConfirm: o.action,
  });
  return r.isConfirmed ? (r.value as T) : undefined;
}

/**
 * Asks for the registration's email (the key to edit or cancel) and checks it with `check` before closing:
 * true = right, a string = the message to show under the field. Resolves to the email, or undefined when closed.
 */
export async function askEmail(check: (email: string) => Promise<true | string>): Promise<string | undefined> {
  const r = await popup().fire({
    icon: "info",
    iconColor: GOLD,
    title: "Masukkan Email",
    text: "Demi keamanan, ubah dan batal pendaftaran memakai email yang dipakai saat mendaftar.",
    input: "email",
    inputPlaceholder: "nama@email.com",
    inputAttributes: { autocomplete: "email", "aria-label": "Email pendaftaran" },
    validationMessage: "Alamat email tidak valid.",
    showCancelButton: true,
    confirmButtonText: "Lanjutkan",
    cancelButtonText: "Batal",
    customClass: { confirmButton: btn.gold, cancelButton: btn.quiet },
    showLoaderOnConfirm: true,
    allowOutsideClick: () => !Swal.isLoading(),
    preConfirm: async (email: string) => {
      const ok = await check(email.trim());
      if (ok === true) return email.trim();
      Swal.showValidationMessage(ok);
      return false;
    },
  });
  return r.isConfirmed ? (r.value as string) : undefined;
}

/** Gold stars from both sides, above the popup. canvas-confetti skips itself for reduced motion. */
function stars() {
  const shot = { particleCount: 40, spread: 65, startVelocity: 55, shapes: ["star"] as confetti.Shape[], colors: [GOLD, "#c9a227", "#fff8e1"], zIndex: 2000, disableForReducedMotion: true };
  void confetti({ ...shot, angle: 60, origin: { x: 0, y: 0.75 } });
  void confetti({ ...shot, angle: 120, origin: { x: 1, y: 0.75 } });
  setTimeout(() => void confetti({ ...shot, particleCount: 25, spread: 100, origin: { x: 0.5, y: 0.35 } }), 350);
}

export function celebrate(title: string, body: HTMLElement, button: string) {
  stars();
  return popup().fire({ icon: "success", iconColor: GOLD, title, html: body, confirmButtonText: button, customClass: { confirmButton: btn.gold } });
}

/** Steps and rules, for anyone who wants to read them again before filling in the form. */
export function guide(steps: string[], rules: string[]) {
  const list = (tag: "ol" | "ul", items: string[]) =>
    el(tag, `${tag === "ol" ? "list-decimal" : "list-disc"} space-y-2 pl-5 text-left marker:text-gold`, ...items.map((t) => el("li", "", t)));
  return popup().fire({
    icon: "info",
    iconColor: GOLD,
    title: "Tata Cara & Ketentuan",
    html: el("div", "text-left",
      el("p", "font-semibold text-white", "Tata cara"),
      el("div", "mt-2", list("ol", steps)),
      el("p", "mt-5 font-semibold text-white", "Ketentuan"),
      el("div", "mt-2", list("ul", rules)),
    ),
    confirmButtonText: "Mengerti",
    customClass: { confirmButton: btn.gold },
  });
}

export function fail(title: string, text: string) {
  return popup().fire({ icon: "error", title, text, confirmButtonText: "Mengerti", customClass: { confirmButton: btn.gold } });
}
