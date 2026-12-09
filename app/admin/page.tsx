"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, FileSpreadsheet, FileText, LogOut, RefreshCw, Search } from "lucide-react";
import { CheckIn } from "./checkin";
import { btn, Logo } from "@/components/ui";
import { event } from "@/lib/event";
import { fmtTime, tickedAt, toExcel, toPdf, type AdminRow as Row } from "@/lib/export";
import type { Service } from "@/lib/rules";

const KEY = "natal-admin";
const headerBtn = "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm text-white/80 hover:bg-white/10 hover:text-white";
const field = "min-h-11 w-full rounded-xl border border-white/20 bg-night px-3 text-base text-white placeholder:text-white/55 outline-none focus:border-gold";

export default function Admin() {
  const [password, setPassword] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [serviceId, setServiceId] = useState(0); // 0 = all
  const [exporting, setExporting] = useState<"xlsx" | "pdf">();
  const [tab, setTab] = useState<"checkin" | "list">("checkin");

  const load = useCallback(async (pw: string): Promise<Row[] | undefined> => {
    setBusy(true);
    setError(undefined);
    try {
      const [res, svc] = await Promise.all([
        fetch("/api/admin/registrations", { headers: { authorization: `Bearer ${pw}` }, cache: "no-store" }),
        fetch("/api/services", { cache: "no-store" }),
      ]);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          sessionStorage.removeItem(KEY);
          setPassword(null);
        }
        setError(data.error ?? "Gagal memuat data.");
        return;
      }
      sessionStorage.setItem(KEY, pw); // tab-only: closing the tab logs out
      setPassword(pw);
      setRows(data);
      if (svc.ok) setServices(await svc.json());
      return data;
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved) void load(saved);
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return (rows ?? []).filter(
      (r) =>
        (!serviceId || r.service.id === serviceId) &&
        (!q || r.names.some((n) => n.toLowerCase().includes(q)) || r.email?.includes(q) || (digits.length >= 3 && r.phone.includes(digits))),
    );
  }, [rows, query, serviceId]);

  if (!password || !rows) {
    return (
      <Shell>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const pw = new FormData(e.currentTarget).get("password");
            if (typeof pw === "string" && pw) void load(pw);
          }}
          className="mx-4 mt-16 rounded-2xl border border-white/10 bg-navy p-6 sm:mx-auto sm:max-w-sm"
        >
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Admin Pendaftaran</h1>
          <p className="mt-1 text-sm text-white/65">{event.title}</p>
          <label htmlFor="password" className="mt-5 block font-semibold">Password admin</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className={field + " mt-2 py-3"}
          />
          {error && <p role="alert" className="mt-3 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
          <button type="submit" disabled={busy} className={btn.gold + " mt-5 w-full"}>{busy ? "Memeriksa…" : "Masuk"}</button>
        </form>
      </Shell>
    );
  }

  const seats = (list: Row[]) => list.reduce((n, r) => n + r.names.length, 0);

  const svc = services.find((x) => x.id === serviceId);
  async function save(kind: "xlsx" | "pdf") {
    setExporting(kind);
    try {
      if (kind === "xlsx") await toExcel(filtered);
      else await toPdf(filtered, `${event.date} · ${svc ? `${svc.time} WIB, ${svc.name}` : "Semua jam"} · ${filtered.length} pendaftaran, ${seats(filtered)} jemaat · dicetak ${fmtTime(new Date().toISOString())}`);
    } catch {
      setError("File gagal dibuat. Coba lagi.");
    } finally {
      setExporting(undefined);
    }
  }
  // Running number per person across the groups.
  const firstNo = filtered.reduce<number[]>((acc, r, i) => [...acc, i ? acc[i - 1] + filtered[i - 1].names.length : 1], []);

  return (
    <Shell
      actions={
        <>
          <button type="button" onClick={() => void load(password)} disabled={busy} aria-label="Muat ulang" className={headerBtn}>
            <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} aria-hidden /> <span className="hidden sm:inline">Muat ulang</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem(KEY);
              setPassword(null);
              setRows(null);
            }}
            aria-label="Keluar"
            className={headerBtn}
          >
            <LogOut className="size-4" aria-hidden /> <span className="hidden sm:inline">Keluar</span>
          </button>
        </>
      }
    >
      <div className="mx-auto max-w-6xl px-4 pb-16 print:px-0">
        <div role="tablist" aria-label="Halaman admin" className="mx-auto mt-6 grid max-w-lg grid-cols-2 gap-1 rounded-2xl bg-white/5 p-1 print:hidden">
          {([["checkin", "Check-in"], ["list", "Daftar & Unduh"]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-12 rounded-xl font-semibold transition-colors ${tab === id ? "bg-gold text-ink" : "text-white/80 hover:bg-white/10"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="mt-3 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200 print:hidden">{error}</p>}

        {tab === "checkin" ? (
          <div className="mt-6">
            <CheckIn
              rows={rows}
              services={services}
              password={password}
              reload={() => load(password)}
              setCheckins={(phone, checkins) => setRows((rs) => rs && rs.map((r) => (r.phone === phone ? { ...r, checkins } : r)))}
            />
          </div>
        ) : (
        <>
        <h1 className="mt-8 font-display text-3xl font-extrabold tracking-tight print:text-black">Daftar Pendaftar</h1>
        <p className="mt-1 text-sm text-white/70 print:text-black">{event.title}, {event.date}</p>

        <div className="mt-6 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3 print:hidden">
          <Stat label="Total" value={`${seats(rows)} jemaat`} sub={`${rows.length} pendaftaran`} />
          {services.map((s) => {
            const mine = rows.filter((r) => r.service.id === s.id);
            return <Stat key={s.id} label={`${s.name} · ${s.time} WIB`} value={`${seats(mine)} / ${s.capacity}`} sub={`${mine.length} pendaftaran · sisa ${s.remaining}`} />;
          })}
        </div>

        <div className="mt-5 grid grid-cols-2 items-center gap-3 md:grid-cols-[1fr_16rem_auto_auto] print:hidden">
          <label className="relative col-span-2 md:col-span-1">
            <span className="sr-only">Cari nama, nomor HP atau email</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/55" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, nomor HP, email…"
              className={field + " pl-9"}
            />
          </label>
          <label className="col-span-2 min-w-0 md:col-span-1">
            <span className="sr-only">Filter jam ibadah</span>
            <select
              value={serviceId}
              onChange={(e) => setServiceId(Number(e.target.value))}
              className={field}
            >
              <option value={0}>Semua jam</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.time} WIB · {s.name}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => void save("xlsx")} disabled={!filtered.length || !!exporting} className={btn.gold + " min-h-11"}>
            <FileSpreadsheet className="size-4" aria-hidden /> {exporting === "xlsx" ? "Membuat…" : "Excel"}
          </button>
          <button type="button" onClick={() => void save("pdf")} disabled={!filtered.length || !!exporting} className={btn.outline + " min-h-11"}>
            <FileText className="size-4" aria-hidden /> {exporting === "pdf" ? "Membuat…" : "PDF"}
          </button>
        </div>

        <p className="mt-4 text-sm text-white/70 print:text-black" role="status">
          Menampilkan {filtered.length} pendaftaran ({seats(filtered)} jemaat)
        </p>

        {/* Phones (ushers at the door): cards. */}
        <ul className="mt-3 space-y-3 md:hidden print:hidden">
          {filtered.map((r) => (
            <li key={r.phone} className="rounded-2xl border border-white/10 bg-navy p-4">
              <div className="flex items-start justify-between gap-3">
                <ol className="list-decimal space-y-1 pl-5 font-semibold marker:text-white/50">{r.names.map((n, i) => <li key={i}>{n}<Here at={tickedAt(r, n)} /></li>)}</ol>
                <span className="shrink-0 font-display text-lg font-extrabold tabular-nums text-gold">{r.service.time}</span>
              </div>
              <p className="mt-2 break-all text-sm text-white/70"><span className="tabular-nums">{r.phone}</span>{r.email && `, ${r.email}`}</p>
              <p className="mt-0.5 text-sm text-white/55">Daftar {fmtTime(r.createdAt)}</p>
            </li>
          ))}
        </ul>

        {/* Desktop and print: one row per person; a registration's details span its names, a line between registrations. */}
        {filtered.length > 0 && (
        <div className="mt-3 hidden overflow-x-auto rounded-2xl border border-white/10 bg-navy md:block lg:overflow-visible print:block print:border-0 print:bg-white print:text-black">
          <table className="w-full text-left text-sm">
            <thead className="bg-navy text-white/60 lg:sticky lg:top-0 lg:z-10 lg:shadow-[0_1px_0_rgb(255_255_255/0.1)] print:bg-white print:text-black">
              <tr>
                <th className="w-14 px-4 py-3">No</th>
                <th className="px-4 py-3">Nama Jemaat</th>
                <th className="px-4 py-3">Jam</th>
                <th className="px-4 py-3">No HP</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Daftar</th>
              </tr>
            </thead>
            {filtered.map((r, i) => (
              <tbody key={r.phone} className="break-inside-avoid border-t border-white/15 print:border-slate-300">
                {r.names.map((n, j) => (
                  <tr key={j} className="align-top">
                    <td className={`px-4 tabular-nums text-white/55 print:text-black ${j ? "pt-1" : "pt-4"} ${j === r.names.length - 1 ? "pb-4" : "pb-1"}`}>{firstNo[i] + j}</td>
                    <td className={`px-4 font-medium ${j ? "pt-1" : "pt-4"} ${j === r.names.length - 1 ? "pb-4" : "pb-1"}`}>{n}<Here at={tickedAt(r, n)} /></td>
                    {j === 0 && (
                      <>
                        <td rowSpan={r.names.length} className="whitespace-nowrap px-4 py-4">
                          <span className="font-semibold tabular-nums">{r.service.time}</span>
                          <span className="block text-xs text-white/55 print:text-black">{r.names.length} jemaat</span>
                        </td>
                        <td rowSpan={r.names.length} className="whitespace-nowrap px-4 py-4 tabular-nums">{r.phone}</td>
                        <td rowSpan={r.names.length} className="break-all px-4 py-4">{r.email}</td>
                        <td rowSpan={r.names.length} className="whitespace-nowrap px-4 py-4 text-white/60 print:text-black">{fmtTime(r.createdAt)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        )}
        {!filtered.length && <p className="mt-6 text-white/70">Belum ada data yang cocok.</p>}
        </>
        )}
      </div>
    </Shell>
  );
}

function Shell({ actions, children }: { actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-night print:bg-white">
      <header className="border-b border-white/10 print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Logo />
          <div className="flex items-center gap-1">{actions}</div>
        </div>
      </header>
      <main id="main">{children}</main>
    </div>
  );
}

/** "✓ Hadir 19.05" after a name the usher ticked. */
function Here({ at }: { at?: string }) {
  if (!at) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap text-xs font-normal text-gold print:text-black">
      <Check className="size-3.5" aria-hidden /> Hadir {new Date(at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}
    </span>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="bg-navy p-5">
      <p className="text-sm text-white/70">{label}</p>
      <p className="mt-1 font-display text-3xl font-extrabold tabular-nums tracking-tight">{value}</p>
      <p className="mt-0.5 text-sm text-white/60">{sub}</p>
    </div>
  );
}
