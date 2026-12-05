"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, CircleAlert, ScanLine, Search, UserCheck } from "lucide-react";
import { btn } from "@/components/ui";
import { tickedAt, type AdminRow } from "@/lib/export";
import { parseTicket, showTicket, type Service } from "@/lib/rules";

const SERVICE_KEY = "natal-usher-service";
const field = "min-h-12 w-full rounded-xl border border-white/20 bg-night px-3 text-base text-white placeholder:text-white/55 outline-none focus:border-gold";
const here = (r: AdminRow) => r.names.filter((n) => tickedAt(r, n)).length;

/** Camera view; calls onCode with each QR it reads. qr-scanner loads on demand (and falls back to its worker on iPhone). */
function Scanner({ onCode, onError }: { onCode: (text: string) => void; onError: (msg: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onCode, onError });
  cb.current = { onCode, onError };
  useEffect(() => {
    let stop = () => {};
    let gone = false;
    void import("qr-scanner").then(async ({ default: QrScanner }) => {
      if (gone || !video.current) return;
      const s = new QrScanner(video.current, (r) => cb.current.onCode(r.data), {
        returnDetailedScanResult: true,
        highlightScanRegion: true,
        highlightCodeOutline: true,
        maxScansPerSecond: 8,
        preferredCamera: "environment",
      });
      stop = () => s.destroy();
      await s.start().catch(() => cb.current.onError("Kamera tidak bisa dibuka. Izinkan akses kamera di browser, atau cari dengan nama / nomor HP."));
    });
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return (
    <div className="relative overflow-hidden rounded-2xl bg-black">
      <video ref={video} muted playsInline className="aspect-square w-full object-cover sm:aspect-video" />
    </div>
  );
}

export function CheckIn(props: {
  rows: AdminRow[];
  services: Service[];
  password: string;
  reload: () => Promise<AdminRow[] | undefined>;
  setCheckins: (phone: string, checkins: Record<string, string>) => void;
}) {
  const { rows, services } = props;
  // Which service is at the door now; remembered per phone, first guess from the clock.
  const [serviceId, setServiceId] = useState(1);
  useEffect(() => {
    setServiceId(Number(localStorage.getItem(SERVICE_KEY)) || (new Date().getHours() < 18 ? 1 : services[services.length - 1]?.id ?? 1));
  }, [services]);
  const [scanning, setScanning] = useState(false);
  const [phone, setPhone] = useState<string>();
  const [query, setQuery] = useState("");
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);
  const row = rows.find((r) => r.phone === phone);
  const handled = useRef("");

  async function onCode(text: string) {
    const t = parseTicket(text);
    if (!t || handled.current === t) return; // the camera reads the same code many times a second
    handled.current = t;
    const found = rows.find((r) => r.ticket === t) ?? (await props.reload())?.find((r) => r.ticket === t); // maybe registered since the list loaded
    navigator.vibrate?.(found ? 60 : [60, 80, 60]);
    if (!found) return setNote(`QR ${showTicket(t)} tidak terdaftar. Cari dengan nama atau nomor HP.`);
    setNote(undefined);
    setScanning(false);
    setPhone(found.phone);
  }

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const digits = q.replace(/\D/g, "");
    const t = parseTicket(q);
    return rows
      .filter((r) => r.ticket === t || r.names.some((n) => n.toLowerCase().includes(q)) || (digits.length >= 4 && r.phone.includes(digits)))
      .slice(0, 8);
  }, [rows, query]);

  async function mark(names: string[], present: boolean) {
    if (!row) return;
    setBusy(true);
    setNote(undefined);
    try {
      const res = await fetch("/api/admin/checkin", {
        method: "POST",
        headers: { authorization: `Bearer ${props.password}`, "content-type": "application/json" },
        body: JSON.stringify({ phone: row.phone, names, present }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) props.setCheckins(row.phone, data.checkins);
      else setNote(data.error ?? "Gagal menyimpan. Coba lagi.");
    } catch {
      setNote("Tidak dapat terhubung ke server. Periksa sinyal, lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const next = () => {
    setPhone(undefined);
    setQuery("");
    setNote(undefined);
    handled.current = "";
    setScanning(true);
  };

  const svc = services.find((s) => s.id === serviceId);
  const wrongService = row && svc && row.service.id !== svc.id;

  return (
    <div className="mx-auto max-w-lg">
      <label className="block">
        <span className="text-sm text-white/70">Ibadah yang sedang check-in</span>
        <select
          value={serviceId}
          onChange={(e) => {
            setServiceId(Number(e.target.value));
            localStorage.setItem(SERVICE_KEY, e.target.value);
          }}
          className={field + " mt-1 font-semibold"}
        >
          {services.map((s) => <option key={s.id} value={s.id}>{s.time} WIB · {s.name}</option>)}
        </select>
      </label>

      <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10">
        {services.map((s) => {
          const mine = rows.filter((r) => r.service.id === s.id);
          return (
            <div key={s.id} className={`p-4 ${s.id === serviceId ? "bg-navy-2" : "bg-navy"}`}>
              <p className="text-sm text-white/70">Hadir {s.time}</p>
              <p className="font-display text-2xl font-extrabold tabular-nums">
                {mine.reduce((n, r) => n + here(r), 0)}
                <span className="text-base font-semibold text-white/60"> / {mine.reduce((n, r) => n + r.names.length, 0)}</span>
              </p>
            </div>
          );
        })}
      </div>

      {note && (
        <p role="alert" className="mt-4 flex gap-2 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-red-100">
          <CircleAlert className="size-5 shrink-0" aria-hidden /> {note}
        </p>
      )}

      {row ? (
        <section aria-label="Data jemaat" className="mt-4 rounded-2xl border border-white/10 bg-navy p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-white/70">{row.service.name}</p>
              <p className="font-display text-4xl font-extrabold tabular-nums tracking-tight text-gold">{row.service.time} WIB</p>
            </div>
            <p className="text-right text-sm text-white/70">
              Sudah masuk
              <span className="block font-display text-3xl font-extrabold tabular-nums text-white">{here(row)}/{row.names.length}</span>
            </p>
          </div>
          {wrongService && (
            <p role="alert" className="mt-3 rounded-xl bg-red-600 p-3 font-semibold text-white">
              Terdaftar untuk {row.service.name} ({row.service.time} WIB), bukan ibadah ini.
            </p>
          )}
          <ul className="mt-4 space-y-2">
            {row.names.map((n, i) => {
              const on = !!tickedAt(row, n);
              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={busy}
                    onClick={() => void mark([n], !on)}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-lg font-semibold transition-colors disabled:opacity-60 ${
                      on ? "border-gold bg-gold/15 text-white" : "border-white/20 text-white hover:border-white/40"
                    }`}
                  >
                    <span className={`grid size-7 shrink-0 place-items-center rounded-md border-2 ${on ? "border-gold bg-gold text-ink" : "border-white/40"}`}>
                      {on && <Check className="size-5" strokeWidth={3} aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1 break-words">{n}</span>
                    {on && <span className="text-sm font-normal text-white/70">Hadir</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {here(row) < row.names.length && (
            <button type="button" disabled={busy} onClick={() => void mark(row.names.filter((n) => !tickedAt(row, n)), true)} className={btn.gold + " mt-4 w-full text-lg"}>
              <UserCheck className="size-5" aria-hidden /> Semua Hadir
            </button>
          )}
          <p className="mt-3 text-sm text-white/60">
            {row.phone} · kode {showTicket(row.ticket)}
          </p>
          <button type="button" onClick={next} className={btn.outline + " mt-4 w-full"}>
            <ScanLine className="size-5" aria-hidden /> Scan Berikutnya
          </button>
        </section>
      ) : (
        <div className="mt-4">
          {scanning ? (
            <>
              <Scanner onCode={(t) => void onCode(t)} onError={(m) => (setScanning(false), setNote(m))} />
              <p className="mt-2 text-center text-sm text-white/70">Arahkan kamera ke QR tiket jemaat.</p>
              <button type="button" onClick={() => setScanning(false)} className={btn.quiet + " mt-3 w-full"}>Tutup Kamera</button>
            </>
          ) : (
            <button type="button" onClick={next} className={btn.gold + " w-full text-lg"}>
              <Camera className="size-5" aria-hidden /> Scan QR
            </button>
          )}

          <label className="relative mt-5 block">
            <span className="text-sm text-white/70">Tanpa QR? Cari nama, nomor HP, atau kode</span>
            <Search className="pointer-events-none absolute bottom-4 left-3 size-4 text-white/55" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Contoh: Budi atau 0812…" className={field + " mt-1 pl-9"} />
          </label>
          {query.trim().length >= 2 && (
            <ul className="mt-2 divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-navy">
              {matches.map((r) => (
                <li key={r.phone}>
                  <button type="button" onClick={() => (setPhone(r.phone), setScanning(false))} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-white/5">
                    <span className="min-w-0">
                      <span className="block break-words font-semibold">{r.names.join(", ")}</span>
                      <span className="block text-sm tabular-nums text-white/60">{r.phone}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm">
                      <span className="block font-semibold tabular-nums text-gold">{r.service.time}</span>
                      <span className="text-white/60">{here(r)}/{r.names.length} hadir</span>
                    </span>
                  </button>
                </li>
              ))}
              {!matches.length && <li className="px-4 py-3 text-white/70">Tidak ditemukan.</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
