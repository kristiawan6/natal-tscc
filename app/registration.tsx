"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, AnimatePresence, motion, MotionConfig, useInView, useReducedMotion } from "motion/react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Info, Plus, QrCode, X } from "lucide-react";
import { GooeyToaster, gooeyToast } from "goey-toast";
import "goey-toast/styles.css";
import { Ticket } from "@/components/ticket";
import { btn, Footer, Header, Scene, Village } from "@/components/ui";
import type { Art } from "@/lib/art";
import { event, rules, steps } from "@/lib/event";
import { askEmail, celebrate, confirm, el, fail, guide } from "@/lib/popup";
import { cleanNames, DUPLICATE, hasDuplicate, isEmail, MAX_NAMES, normalizePhone, type Registration, type Service } from "@/lib/rules";

type View =
  | { name: "home" }
  | { name: "phone"; mode: "daftar" | "cek" }
  // auth: the registration's email, typed and checked; edit and cancel need it.
  | { name: "form"; phone: string; existing?: Registration; auth?: string }
  | { name: "detail"; reg: Registration; auth?: string }
  | { name: "success"; reg: Registration }
  | { name: "notfound"; phone: string }
  | { name: "cancelled" };

type ApiResult = { status: number; data: { error?: string; registration?: Registration } & Record<string, unknown> };

async function api(path: string, body?: object): Promise<ApiResult> {
  try {
    const res = await fetch(`/api${path}`, body
      ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
      : { cache: "no-store" });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  } catch {
    return { status: 0, data: { error: "Tidak dapat terhubung. Periksa koneksi internet Anda." } };
  }
}

const fmt = (n: number) => n.toLocaleString("id-ID");

/* Motion: one easing, short durations. MotionConfig reducedMotion="user" drops transforms for people who asked for less motion. */
const ease = [0.16, 1, 0.3, 1] as const;
const rise = { hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0, transition: { duration: 0.8, ease } } };
const stagger = (gap: number) => ({ show: { transition: { staggerChildren: gap } } });
/** Fade up once when scrolled into view. */
const inView = (i = 0) => ({
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.4 },
  transition: { duration: 0.7, ease, delay: i * 0.08 },
});

/** Counts up to `to` when it scrolls into view (from the last shown value when the quota changes). */
function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  const seen = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  useLayoutEffect(() => {
    if (!reduce && ref.current) ref.current.textContent = fmt(last.current);
  }, [reduce]);
  useEffect(() => {
    const el = ref.current;
    if (!seen || !el) return;
    if (reduce) return void (el.textContent = fmt(to));
    const c = animate(last.current, to, { duration: 1.4, ease, onUpdate: (v) => (el.textContent = fmt(Math.round(v))) });
    last.current = to;
    return () => c.stop();
  }, [seen, to, reduce]);
  // Screen readers get the real number, never the animated one.
  return (
    <>
      <span ref={ref} aria-hidden>{fmt(to)}</span>
      <span className="sr-only">{fmt(to)}</span>
    </>
  );
}

export default function Registration({ art }: { art: Art }) {
  const [view, setViewState] = useState<View>({ name: "home" });
  const [services, setServices] = useState<Service[] | null>(null);
  const [servicesError, setServicesError] = useState(false);

  const loadServices = useCallback(async () => {
    const { status, data } = await api("/services");
    if (status === 200 && Array.isArray(data)) setServices(data as Service[]);
    else setServicesError(true);
  }, []);
  useEffect(() => void loadServices(), [loadServices]);

  // Each step is a history entry, so the phone's back button goes to the previous step, not off the site.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      setViewState((e.state?.view as View) ?? { name: "home" });
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const setView = (v: View) => {
    if (v.name === "home") history.replaceState(null, "");
    else history.pushState({ view: v }, "");
    setViewState(v);
    window.scrollTo({ top: 0 });
  };
  const home = () => setView({ name: "home" });

  const stepKey = view.name === "phone" ? `phone-${view.mode}` : view.name === "form" ? `form-${view.existing ? "edit" : "new"}` : view.name;

  return (
    <MotionConfig reducedMotion="user">
      <Scene />
      <GooeyToaster position="top-center" theme="dark" />
      <div className="relative flex min-h-dvh flex-col overflow-x-clip">
        <Header onHome={home} />
        <main id="main" className="flex-1 px-5">
          <AnimatePresence mode="wait">
          {view.name === "home" ? (
            <motion.div key="home" exit={{ opacity: 0, transition: { duration: 0.15 } }}>
              <Home art={art} services={services} error={servicesError} go={setView} />
            </motion.div>
          ) : (
            <motion.div
              key={stepKey}
              className="mx-auto mt-8 max-w-lg"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.45, ease } }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
            >
              {view.name === "phone" && <PhoneStep key={view.mode} mode={view.mode} go={setView} back={home} />}
              {view.name === "form" && (
                <FormStep
                  key={view.existing ? "edit" : "new"}
                  phone={view.phone}
                  existing={view.existing}
                  auth={view.auth}
                  services={services}
                  reload={loadServices}
                  go={setView}
                  back={() => (view.existing ? setView({ name: "detail", reg: view.existing, auth: view.auth }) : setView({ name: "phone", mode: "daftar" }))}
                />
              )}
              {view.name === "detail" && <Detail reg={view.reg} auth={view.auth} reload={loadServices} go={setView} back={home} />}
              {view.name === "success" && <Success reg={view.reg} back={home} />}
              {view.name === "notfound" && (
                <Message
                  title="Pendaftaran Belum Ditemukan"
                  action={{ label: "Daftar Sekarang", onClick: () => setView({ name: "form", phone: view.phone }) }}
                  back={home}
                >
                  Nomor HP <b className="font-semibold text-white">{view.phone}</b> belum ditemukan dalam data kami.
                </Message>
              )}
              {view.name === "cancelled" && (
                <Message
                  title="Pendaftaran Dibatalkan"
                  action={{ label: "Kembali ke Beranda", onClick: home }}
                >
                  Kursi Anda sudah dilepas untuk jemaat lain. Anda dapat mendaftar kembali selama kuota masih tersedia.
                </Message>
              )}
            </motion.div>
          )}
          </AnimatePresence>
          {view.name !== "home" && <Village src={art.village} className="relative left-1/2 mt-10 w-screen -translate-x-1/2" />}
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
}

/* ─────────────────────────────── Home ─────────────────────────────── */

function Home({ art, services, error, go }: { art: Art; services: Service[] | null; error: boolean; go: (v: View) => void }) {
  return (
    <>
      <motion.section initial="hidden" animate="show" variants={stagger(0.1)} className="relative z-10 mx-auto max-w-5xl pt-10 sm:pt-20">
        <motion.p variants={rise} className="font-semibold text-gold">Ibadah Natal Rayon 1i</motion.p>
        {/* Words rise out of a clipped line; padding keeps the "y" descender visible. */}
        <motion.h1 variants={stagger(0.12)} className="mt-3 font-display text-[3.25rem] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-7xl lg:text-[5.5rem]">
          {["Merry", "Christmas"].map((w) => (
            <span key={w} className="-mb-[0.14em] block overflow-hidden pb-[0.14em]">
              <motion.span className="block" variants={{ hidden: { y: "110%" }, show: { y: 0, transition: { duration: 0.9, ease } } }}>
                {w}
              </motion.span>
            </span>
          ))}
        </motion.h1>
        <motion.p variants={rise} className="mt-6 max-w-md text-lg leading-relaxed text-white/80">
          Rayakan kasih dan sukacita Natal bersama keluarga besar TSCC dan SCC.
          <span className="mt-1 block font-semibold text-white">{event.date}, {event.venue}</span>
        </motion.p>
        <motion.div variants={rise} className="mt-8 grid gap-3 sm:flex">
          <button type="button" onClick={() => go({ name: "phone", mode: "daftar" })} className={btn.gold + " sm:px-7"}>
            Daftar Ibadah Natal <ArrowRight className="size-5" aria-hidden />
          </button>
          <button type="button" onClick={() => go({ name: "phone", mode: "cek" })} className={btn.outline + " sm:px-7"}>
            Cek Pendaftaran
          </button>
        </motion.div>
      </motion.section>
      {art.hero ? <HeroArt hero={art.hero} /> : <Village className="relative left-1/2 mt-4 w-screen -translate-x-1/2" />}

      <section aria-labelledby="jadwal" className="relative mx-auto -mt-6 grid max-w-5xl gap-6 sm:-mt-10 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-12">
        <motion.div {...inView()}>
          <h2 id="jadwal" className="font-display text-3xl font-extrabold tracking-tight">Jadwal Ibadah Natal</h2>
          <p className="mt-2 max-w-xs text-white/70">{event.date} di {event.venue}. Silakan pilih jadwal ibadah yang tersedia.</p>
        </motion.div>
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {services?.map((s, i) => (
            <motion.li key={s.id} {...inView(i + 1)} className="flex items-end justify-between gap-4 py-5">
              <div>
                <p className="text-white/70">{s.name}</p>
                <p className="mt-1 font-display text-5xl font-extrabold tabular-nums tracking-tight">
                  {s.time}
                  <span className="ml-2 font-sans text-base font-semibold tracking-normal text-white/60">WIB</span>
                </p>
              </div>
              <p className="pb-1 text-right text-sm">
                {s.remaining > 0 ? (
                  <>
                    <span className="block text-white/60">Kuota tersisa</span>
                    <span className="text-xl font-bold tabular-nums text-gold"><CountUp to={s.remaining} /></span>
                  </>
                ) : (
                  <span className="font-semibold text-red-300">Kuota penuh</span>
                )}
              </p>
            </motion.li>
          ))}
          {!services && (
            <li className="py-8 text-white/70" role="status">
              {error ? "Jadwal belum dapat dimuat. Muat ulang halaman sebentar lagi." : "Memuat jadwal…"}
            </li>
          )}
        </ul>
      </section>

      {art.flyer && (
        <section aria-label="Flyer ibadah" className="mx-auto mt-16 max-w-md overflow-hidden rounded-2xl border border-white/10">
          <Image src={art.flyer.src} alt={`Flyer ${event.title}`} width={art.flyer.width} height={art.flyer.height} className="h-auto w-full" sizes="(min-width: 448px) 448px, 100vw" />
        </section>
      )}

      <section aria-labelledby="info" className="mx-auto mb-20 mt-16 max-w-5xl">
        <motion.h2 {...inView()} id="info" className="font-display text-3xl font-extrabold tracking-tight">Tata Cara &amp; Ketentuan</motion.h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <motion.div {...inView(1)} className="rounded-2xl border border-white/10 bg-navy p-6">
            <h3 className="font-display text-xl font-extrabold">Tata Cara Pendaftaran</h3>
            <ol className="mt-4 space-y-4">
              {steps.map((t, i) => (
                <li key={i} className="flex gap-3 text-lg leading-relaxed text-white/85">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gold font-display font-extrabold tabular-nums text-ink" aria-hidden>{i + 1}</span>
                  <span><span className="sr-only">Langkah {i + 1}: </span>{t}</span>
                </li>
              ))}
            </ol>
          </motion.div>
          <motion.div {...inView(2)} className="rounded-2xl border border-white/10 bg-navy p-6">
            <h3 className="font-display text-xl font-extrabold">Ketentuan</h3>
            <ul className="mt-4 space-y-3">
              {rules.map((t, i) => (
                <li key={i} className="flex gap-3 text-lg leading-relaxed text-white/85">
                  <Check className="mt-1.5 size-5 shrink-0 text-gold" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-5 border-t border-white/10 pt-4 text-white/70">{event.date}, {event.venue}.</p>
          </motion.div>
        </div>
      </section>
    </>
  );
}

/**
 * Hero art below the call to action: the image's empty sky slides up behind the text (negative margin),
 * so the chapel always sits under the button. Margins match where the prompts put the cross:
 * ~68% of the width down on the portrait art, ~28% on the landscape art.
 */
function HeroArt({ hero }: { hero: NonNullable<Art["hero"]> }) {
  return (
    <div aria-hidden="true" className="fade-edges pointer-events-none relative left-1/2 -mt-[calc(68vw-2rem)] w-screen -translate-x-1/2 sm:-mt-[calc(28vw-2rem)]">
      {/* The chapel settles in slowly behind the call to action. */}
      <motion.div initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.6, ease, delay: 0.2 }}>
        <Image src={hero.mobile} alt="" width={1024} height={1536} sizes="100vw" priority className="h-auto w-full sm:hidden" />
        <Image src={hero.desktop} alt="" width={1536} height={1024} sizes="100vw" priority className="hidden h-auto w-full sm:block" />
      </motion.div>
    </div>
  );
}

/* ─────────────────────────── Shared pieces ─────────────────────────── */

const fieldBase = "w-full rounded-xl border border-white/25 bg-night/70 px-4 py-3 text-base text-white placeholder:text-white/55 outline-none transition-[border-color] focus:border-gold aria-[invalid=true]:border-red-400";
const field = `mt-2 ${fieldBase}`;
const hint = "mt-1.5 text-sm text-white/65";

function Card(props: { title: string; step?: number; back?: () => void; children: React.ReactNode }) {
  const { title, step, back, children } = props;
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => h.current?.focus(), []); // screen readers land on the new step
  return (
    <section className="rounded-2xl border border-white/10 bg-navy p-6 shadow-[0_24px_64px_-24px_rgb(0_0_0/0.6)] sm:p-8">
      {(back || step) && (
        <div className="-mt-2 mb-5 flex items-center justify-between gap-3 text-sm">
          {back ? (
            <button type="button" onClick={back} className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-white/70 hover:text-white">
              <ArrowLeft className="size-4" aria-hidden /> Kembali
            </button>
          ) : <span />}
          {step && <span className="text-white/60">Tahap {step} dari 3</span>}
        </div>
      )}
      <h1 ref={h} tabIndex={-1} className="font-display text-3xl font-extrabold leading-tight tracking-tight outline-none">
        {title}
      </h1>
      {children}
    </section>
  );
}

function ErrorText({ children }: { children?: string }) {
  return (
    <p role="alert" className={children ? "mt-4 flex gap-2 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200" : "sr-only"}>
      {children && <CircleAlert className="size-5 shrink-0" aria-hidden />}
      {children}
    </p>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-4 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm text-white/60">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  );
}

function Summary({ reg }: { reg: Registration }) {
  return (
    <dl className="mt-6 divide-y divide-white/10 border-y border-white/10">
      <Row label="Jadwal Ibadah">
        <span className="font-display text-3xl font-extrabold tabular-nums tracking-tight text-gold">{reg.service.time} WIB</span>
        <span className="mt-1 block text-sm text-white/70">{reg.service.name}, {event.date}</span>
        <span className="block text-sm text-white/70">{event.venue}</span>
      </Row>
      <Row label={`Daftar Jemaat (${reg.names.length})`}>
        <ol className="list-decimal pl-5 marker:text-white/50">
          {reg.names.map((n, i) => <li key={i}>{n}</li>)}
        </ol>
      </Row>
      <Row label="Nomor HP"><span className="tabular-nums">{reg.phone}</span></Row>
      <Row label="Email">{reg.email}</Row>
    </dl>
  );
}

function Message(props: { title: string; action: { label: string; onClick: () => void }; back?: () => void; children: React.ReactNode }) {
  return (
    <Card title={props.title} back={props.back}>
      <p className="mt-3 leading-relaxed text-white/75">{props.children}</p>
      <button type="button" onClick={props.action.onClick} className={btn.gold + " mt-8 w-full"}>{props.action.label}</button>
    </Card>
  );
}

/* ───────────────────────────── Step 1: phone ───────────────────────────── */

function PhoneStep({ mode, go, back }: { mode: "daftar" | "cek"; go: (v: View) => void; back: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const phone = normalizePhone(value);
    if (!phone) return setError("Nomor HP tidak valid. Contoh: 081234567890.");
    setBusy(true);
    setError(undefined);
    const { status, data } = await api("/lookup", { phone });
    setBusy(false);
    if (status === 200 && data.registration) go({ name: "detail", reg: data.registration });
    else if (status === 404) go(mode === "daftar" ? { name: "form", phone } : { name: "notfound", phone });
    else setError(data.error ?? "Terjadi kesalahan. Coba lagi.");
  }

  return (
    <Card title={mode === "daftar" ? "Daftar Ibadah Natal" : "Cek Pendaftaran"} step={mode === "daftar" ? 1 : undefined} back={back}>
      <p className="mt-3 leading-relaxed text-white/75">
        {mode === "daftar" ? "Masukkan nomor HP aktif yang akan digunakan untuk pendaftaran." : "Masukkan nomor HP yang digunakan saat mendaftar."}
      </p>
      <button type="button" onClick={() => void guide(steps, rules)} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl text-gold underline-offset-4 hover:underline">
        <Info className="size-5" aria-hidden /> Lihat tata cara &amp; ketentuan
      </button>
      <form onSubmit={submit} noValidate className="mt-6">
        <label htmlFor="phone" className="font-semibold">Nomor Handphone</label>
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          maxLength={20}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(undefined);
          }}
          placeholder="Contoh: 081234567890"
          aria-invalid={!!error}
          aria-describedby="phone-hint"
          className={field + " tabular-nums"}
        />
        <p id="phone-hint" className={hint}>
          {mode === "daftar"
            ? "Pastikan nomor HP aktif dan dapat dihubungi. Data Anda akan kami jaga kerahasiaannya."
            : "Data pendaftaran diverifikasi berdasarkan nomor HP."}
        </p>
        <ErrorText>{error}</ErrorText>
        <button type="submit" disabled={busy} className={btn.gold + " mt-6 w-full"}>
          {busy ? "Memeriksa…" : mode === "daftar" ? "Lanjutkan" : "Periksa Pendaftaran"} <ArrowRight className="size-5" aria-hidden />
        </button>
      </form>
    </Card>
  );
}

/* ───────────────────────── Step 2: data jemaat (new / edit) ───────────────────────── */

function FormStep(props: {
  phone: string;
  existing?: Registration;
  auth?: string;
  services: Service[] | null;
  reload: () => Promise<void>;
  go: (v: View) => void;
  back: () => void;
}) {
  const { phone, existing, services } = props;
  const [email, setEmail] = useState("");
  // One field per person; ids keep each input (and its animation) attached to the right row when one is removed.
  const nextId = useRef(0);
  const row = (name = "") => ({ id: nextId.current++, name });
  const [rows, setRows] = useState(() => (existing?.names ?? [""]).map((n) => row(n)));
  const list = useRef<HTMLOListElement>(null);
  const focusRow = (i: number) => requestAnimationFrame(() => list.current?.querySelectorAll("input")[i]?.focus());
  const setName = (i: number, name: string) => {
    setRows((r) => r.map((x, j) => (j === i ? { ...x, name } : x)));
    setError(undefined);
  };
  const addRow = () => {
    setRows((r) => [...r, row()]);
    focusRow(rows.length);
  };
  const removeRow = (i: number) => {
    setRows((r) => r.filter((_, j) => j !== i));
    focusRow(Math.max(i - 1, 0));
  };
  const [serviceId, setServiceId] = useState<number | undefined>(existing?.service.id);
  const [error, setError] = useState<string>();

  const { reload } = props;
  useEffect(() => void reload(), [reload]); // quota may have moved since the page was opened
  const names = cleanNames(rows.map((r) => r.name));
  const seats = Math.max(names.length, 1);
  // Seats this registration already holds don't count against its own service.
  const available = (s: Service) => s.remaining + (existing?.service.id === s.id ? existing.names.length : 0);
  const chosen = services?.find((s) => s.id === serviceId);

  function review(e: React.FormEvent) {
    e.preventDefault();
    const err =
      (!existing || email.trim()) && !isEmail(email.trim()) ? "Alamat email tidak valid." :
      names.length === 0 ? "Isi minimal 1 nama jemaat." :
      names.length > MAX_NAMES ? `Maksimal ${MAX_NAMES} nama jemaat (satu nama per baris).` :
      names.some((n) => n.length < 2) ? "Nama jemaat minimal 2 huruf." :
      hasDuplicate(names) ? DUPLICATE :
      !chosen && services?.every((s) => available(s) < seats) ? "Mohon maaf, kuota semua jam ibadah sudah penuh." :
      !chosen ? "Pilih jadwal ibadah." :
      available(chosen) < names.length ? "Kuota ibadah yang dipilih tidak cukup. Silakan pilih jam ibadah lain." :
      undefined;
    setError(err);
    if (!err && chosen) void save(chosen);
  }

  async function save(s: Service) {
    const mail = email.trim() || props.auth || existing?.email;
    const res = await confirm({
      icon: "question",
      title: existing ? "Simpan Perubahan?" : "Konfirmasi Pendaftaran",
      body: el("div", "",
        el("p", "font-semibold text-white", "Apakah data dan jam ibadah sudah benar?"),
        !existing && el("p", "mt-2", "Kami mengharapkan Bapak/Ibu untuk dapat hadir ketika sudah mengisi form karena kuota tersedia untuk seluruh jemaat Rayon 1i."),
        el("div", "mt-5 border-l-2 border-gold pl-4 text-left text-sm",
          el("p", "font-display text-xl font-extrabold tabular-nums text-white", `${s.time} WIB`),
          el("p", "text-white/70", s.name),
          el("p", "mt-2 text-white", names.join(", ")),
          el("p", "mt-1 break-words text-white/60", mail ? `${phone}, ${mail}` : phone),
        ),
      ),
      confirm: existing ? "Ya, Simpan" : "Ya, Lanjutkan",
      cancel: existing ? "Batal" : "Periksa Lagi",
      action: () => existing
        ? api("/update", { phone, names, serviceId: s.id, email: props.auth, ...(email.trim() && { newEmail: email.trim() }) })
        : api("/register", { phone, names, serviceId: s.id, email: email.trim() }),
    });
    if (!res) return;
    void props.reload();
    const { status, data } = res;
    if ((status === 200 || status === 201) && data.registration) {
      if (existing) gooeyToast.success("Perubahan disimpan", { description: `${data.registration.service.time} WIB, ${data.registration.names.length} jemaat.` });
      props.go(existing ? { name: "detail", reg: data.registration, auth: email.trim().toLowerCase() || props.auth } : { name: "success", reg: data.registration });
    } else if (status === 409 && data.registration) {
      gooeyToast.info("Nomor HP sudah terdaftar", { description: "Ini data pendaftaran Anda sebelumnya." });
      props.go({ name: "detail", reg: data.registration });
    } else {
      void fail(existing ? "Gagal Menyimpan" : "Pendaftaran Gagal", data.error ?? "Terjadi kesalahan. Coba lagi.");
    }
  }

  return (
    <Card
      title={existing ? "Ubah Pendaftaran" : "Lengkapi Data Jemaat"}
      step={existing ? undefined : 2}
      back={props.back}
    >
      <p className="mt-3 text-white/75">Mohon isi data dengan benar.</p>
      <button type="button" onClick={() => void guide(steps, rules)} className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-xl text-gold underline-offset-4 hover:underline">
        <Info className="size-5" aria-hidden /> Lihat tata cara &amp; ketentuan
      </button>
      <form onSubmit={review} noValidate className="mt-6 space-y-6">
        <p className="flex items-baseline justify-between gap-3 border-y border-white/10 py-3">
          <span className="text-sm text-white/60">Nomor HP Terdaftar</span>
          <span className="font-semibold tabular-nums">{phone}</span>
        </p>

        <div>
          <label htmlFor="email" className="font-semibold">
            Alamat Email {existing && <span className="font-normal text-white/60">(opsional)</span>}
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required={!existing}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(undefined);
            }}
            placeholder={existing ? `Saat ini: ${props.auth ?? existing.email}` : "nama@email.com"}
            aria-describedby={existing ? "email-hint" : undefined}
            className={field}
          />
          {existing && <p id="email-hint" className={hint}>Kosongkan jika email tidak diubah.</p>}
        </div>

        <fieldset>
          <legend className="font-semibold">Nama Jemaat</legend>
          <p id="names-hint" className={hint}>Satu kolom untuk satu nama, maksimal {MAX_NAMES} jemaat.</p>
          <ol ref={list} className="mt-3 space-y-3">
            <AnimatePresence initial={false}>
              {rows.map((r, i) => (
                <motion.li
                  key={r.id}
                  layout
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ duration: 0.3, ease }}
                  className="flex items-center gap-3"
                >
                  <span className="w-4 shrink-0 text-right font-display font-extrabold tabular-nums text-gold" aria-hidden>{i + 1}</span>
                  <input
                    type="text"
                    value={r.name}
                    maxLength={80}
                    autoComplete={i === 0 ? "name" : "off"}
                    autoCapitalize="words"
                    enterKeyHint={i < rows.length - 1 ? "next" : "done"}
                    aria-label={`Nama jemaat ${i + 1}`}
                    aria-describedby="names-hint"
                    placeholder="Nama lengkap"
                    onChange={(e) => setName(i, e.target.value)}
                    onKeyDown={(e) => {
                      // Enter moves on instead of submitting the form halfway.
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      focusRow(i + 1);
                    }}
                    className={fieldBase + " min-w-0"}
                  />
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(i)}
                      aria-label={`Hapus jemaat ${i + 1}`}
                      className="grid size-12 shrink-0 place-items-center rounded-xl border border-white/20 text-white/70 transition-colors hover:border-red-400/60 hover:text-red-200"
                    >
                      <X className="size-5" aria-hidden />
                    </button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
          {rows.length < MAX_NAMES && (
            <button type="button" onClick={addRow} className={btn.outline + " mt-3 w-full border-dashed"}>
              <Plus className="size-5" aria-hidden /> Tambah Jemaat
            </button>
          )}
        </fieldset>

        <fieldset>
          <legend className="font-semibold">Pilih Jadwal Ibadah</legend>
          <div className="mt-2 grid gap-3 min-[420px]:grid-cols-2">
            {services?.map((s) => {
              const left = available(s);
              const off = left < seats;
              return (
                <label
                  key={s.id}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold ${
                    serviceId === s.id ? "border-gold bg-gold/10" : "border-white/20 hover:border-white/40"
                  } ${off ? "cursor-not-allowed opacity-50 hover:border-white/20" : ""}`}
                >
                  <input
                    type="radio"
                    name="service"
                    className="mt-1 size-4 shrink-0 accent-gold"
                    checked={serviceId === s.id}
                    disabled={off}
                    onChange={() => {
                      setServiceId(s.id);
                      setError(undefined);
                    }}
                  />
                  <span className="min-w-0 text-sm">
                    <span className="block text-white/70">{s.name}</span>
                    <span className="block whitespace-nowrap font-display text-2xl font-extrabold tabular-nums tracking-tight">
                      {s.time} <span className="font-sans text-xs font-semibold tracking-normal text-white/60">WIB</span>
                    </span>
                    <span className={`block ${left > 0 ? "text-white/60" : "font-semibold text-red-300"}`}>
                      {left > 0 ? `Sisa: ${fmt(left)}` : "Penuh"}
                    </span>
                  </span>
                </label>
              );
            })}
            {!services && <p className="col-span-full text-sm text-white/60">Memuat jadwal…</p>}
          </div>
        </fieldset>

        <ErrorText>{error}</ErrorText>
        <button type="submit" className={btn.gold + " w-full"}>
          {existing ? "Simpan Perubahan" : "Periksa & Konfirmasi"} <ArrowRight className="size-5" aria-hidden />
        </button>
      </form>

    </Card>
  );
}

/* ───────────────────────────── Detail / success ───────────────────────────── */

function Detail({ reg, auth, reload, go, back }: { reg: Registration; auth?: string; reload: () => Promise<void>; go: (v: View) => void; back: () => void }) {
  /** The registration's email: already checked in this visit, or asked for now and checked by the API. */
  let full: Registration | undefined; // what the check returned: with the full email and the ticket
  const unlock = async () =>
    auth ?? askEmail(async (email) => {
      const { status, data } = await api("/lookup", { phone: reg.phone, email });
      full = data.registration;
      return status === 200 || (data.error ?? "Terjadi kesalahan. Coba lagi.");
    });

  async function showQr() {
    const key = await unlock();
    if (!key) return;
    if (!full) { // email already checked this visit (e.g. back from edit): fetch the ticket with it
      const { status, data } = await api("/lookup", { phone: reg.phone, email: key });
      if (status !== 200 || !data.registration) return void fail("QR Belum Bisa Ditampilkan", data.error ?? "Terjadi kesalahan. Coba lagi.");
      full = data.registration;
    }
    go({ name: "detail", reg: full, auth: key.toLowerCase() });
  }

  async function edit() {
    const key = await unlock();
    if (key) go({ name: "form", phone: reg.phone, existing: reg, auth: key.toLowerCase() });
  }

  async function cancel() {
    const key = await unlock();
    if (!key) return;
    const res = await confirm({
      icon: "warning",
      danger: true,
      title: "Batalkan Pendaftaran?",
      body: el("p", "", "Apakah Anda yakin ingin membatalkan seluruh pendaftaran dengan nomor HP ", el("b", "font-semibold text-white", reg.phone), "? Kursi akan dilepas untuk jemaat lain."),
      confirm: "Ya, Batalkan",
      cancel: "Tidak",
      action: () => api("/cancel", { phone: reg.phone, email: key }),
    });
    if (!res) return;
    void reload();
    if (res.status === 200 || res.status === 404) go({ name: "cancelled" });
    else void fail("Gagal Membatalkan", res.data.error ?? "Terjadi kesalahan. Coba lagi.");
  }

  return (
    <Card
      title="Detail Pendaftaran"
      back={back}
    >
      <p className="mt-2 inline-flex items-center gap-2 font-semibold text-gold">
        <Check className="size-5" aria-hidden /> Pendaftaran aktif
      </p>
      {reg.ticket ? (
        <Ticket reg={reg} />
      ) : (
        <button type="button" className={btn.gold + " mt-6 w-full"} onClick={showQr}>
          <QrCode className="size-5" aria-hidden /> Tampilkan QR Tiket
        </button>
      )}
      <Summary reg={reg} />
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button type="button" className={btn.gold} onClick={edit}>
          Edit Pendaftaran
        </button>
        <button type="button" className={btn.danger} onClick={cancel}>
          Cancel Pendaftaran
        </button>
      </div>
      {!auth && <p className={hint + " mt-3"}>Untuk melihat QR tiket, mengubah atau membatalkan, masukkan email yang dipakai saat mendaftar.</p>}
    </Card>
  );
}

function Success({ reg, back }: { reg: Registration; back: () => void }) {
  // A frame after the card took focus, so closing the popup hands focus back to its heading (cancelled on StrictMode's re-run).
  useEffect(() => {
    const id = requestAnimationFrame(() => void celebrate(
      "Pendaftaran Berhasil!",
      el("div", "",
        el("p", "", "Sampai jumpa di Ibadah Natal!"),
        el("p", "mt-4 font-display text-3xl font-extrabold tabular-nums tracking-tight text-gold", `${reg.service.time} WIB`),
        el("p", "text-sm text-white/70", `${event.date}, ${reg.names.length} jemaat`),
        el("p", "text-sm text-white/70", event.venue),
        el("p", "mt-4 text-sm text-white", "QR tiket ada di halaman berikut. Bagikan kepada setiap jemaat dalam pendaftaran ini."),
      ),
      "Lihat QR Tiket",
    ));
    return () => cancelAnimationFrame(id);
  }, [reg]);
  return (
    <Card title="Pendaftaran Berhasil!" step={3}>
      <p className="mt-3 flex gap-2 leading-relaxed text-white/80">
        <Check className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
        Terima kasih telah mendaftar. Sampai jumpa di Ibadah Natal TSCC & SCC!
      </p>
      {reg.ticket && <Ticket reg={reg} />}
      <Summary reg={reg} />
      <p className="mt-4 text-sm text-white/65">QR bisa ditampilkan lagi kapan saja lewat &quot;Cek Pendaftaran&quot; dengan email Anda.</p>
      <button type="button" onClick={back} className={btn.gold + " mt-6 w-full"}>Kembali ke Beranda</button>
    </Card>
  );
}
