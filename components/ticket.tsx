"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Share2 } from "lucide-react";
import { btn } from "@/components/ui";
import { event } from "@/lib/event";
import { showTicket, type Registration } from "@/lib/rules";


/** The ticket as one PNG (QR, time, names), so it survives being forwarded on WhatsApp or printed. */
async function ticketPng(reg: Registration, ticket: string): Promise<Blob> {
  const W = 720, pad = 56, qr = 520;
  const names = reg.names.map((n, i) => `${i + 1}. ${n}`);
  const H = 330 + names.length * 44 + qr + 140;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#0d1d3a";
  g.fillRect(0, 0, W, 120);
  g.fillStyle = "#dcb63c";
  g.font = "bold 34px system-ui, sans-serif";
  g.fillText("Tiket Ibadah Natal", pad, 62);
  g.fillStyle = "#fff";
  g.font = "24px system-ui, sans-serif";
  g.fillText("Tamini Square City Church & Soho City Church", pad, 100);

  g.fillStyle = "#0d1d3a";
  g.font = "bold 72px system-ui, sans-serif";
  g.fillText(`${reg.service.time} WIB`, pad, 210);
  g.font = "26px system-ui, sans-serif";
  g.fillText(`${event.date}`, pad, 252);
  g.fillText(event.venue, pad, 288);
  g.font = "bold 30px system-ui, sans-serif";
  names.forEach((n, i) => g.fillText(n, pad, 342 + i * 44));

  const top = 330 + names.length * 44 + 20;
  const code = document.createElement("canvas");
  await QRCode.toCanvas(code, ticket, { width: qr, margin: 2, errorCorrectionLevel: "M" });
  g.drawImage(code, (W - qr) / 2, top);
  g.textAlign = "center";
  g.font = "bold 40px ui-monospace, monospace";
  g.fillText(showTicket(ticket), W / 2, top + qr + 52);
  g.font = "24px system-ui, sans-serif";
  g.fillStyle = "#475569";
  g.fillText("Tunjukkan QR ini kepada usher di pintu masuk", W / 2, top + qr + 96);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("toBlob"))), "image/png"));
}

/**
 * One QR for the whole registration: the person who registered forwards it to everyone on the list,
 * and the usher ticks each name as they come in. White panel so any phone screen scans well.
 */
export function Ticket({ reg }: { reg: Registration }) {
  const ticket = reg.ticket ?? "";
  const [src, setSrc] = useState<string>();
  const [file, setFile] = useState<File>();
  useEffect(() => {
    if (!ticket) return;
    void QRCode.toDataURL(ticket, { width: 480, margin: 2, errorCorrectionLevel: "M" }).then(setSrc);
    // Made ahead of the click: Safari only allows sharing straight from the tap.
    void ticketPng(reg, ticket).then((b) => setFile(new File([b], `tiket-natal-${reg.service.time.replace(".", "")}-${ticket}.png`, { type: "image/png" })));
  }, [reg, ticket]);

  const canShare = !!file && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });
  const share = () => file && void navigator.share({ files: [file], title: "Tiket Ibadah Natal", text: `Tiket Ibadah Natal ${reg.service.time} WIB, ${event.date}, ${event.venue}. Tunjukkan QR ini kepada usher saat masuk.` }).catch(() => {});
  const save = () => {
    if (!file) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <section aria-labelledby="ticket-title" className="mt-6 rounded-2xl bg-white p-5 text-center text-ink">
      <h2 id="ticket-title" className="font-display text-xl font-extrabold tracking-tight">QR Tiket Masuk</h2>
      <p className="mt-1 text-sm text-slate-600">Untuk {reg.names.length} jemaat · {reg.service.time} WIB</p>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL made in the browser
        <img src={src} alt={`QR tiket, kode ${showTicket(ticket)}`} width={240} height={240} className="mx-auto mt-3 size-60" />
      ) : (
        <div className="mx-auto mt-3 size-60 animate-pulse rounded-lg bg-slate-200" role="status" aria-label="Membuat QR" />
      )}
      <p className="mt-1 font-mono text-2xl font-bold tracking-widest">{showTicket(ticket)}</p>
      <p className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-slate-700">
        Tunjukkan QR ini kepada usher di pintu masuk. Bagikan juga kepada setiap jemaat dalam daftar ini.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {canShare && (
          <button type="button" onClick={share} className={btn.gold}>
            <Share2 className="size-5" aria-hidden /> Bagikan (WhatsApp)
          </button>
        )}
        <button type="button" onClick={save} disabled={!file} className={canShare ? btn.ink : `${btn.ink} sm:col-span-2`}>
          <Download className="size-5" aria-hidden /> Simpan Gambar
        </button>
      </div>
    </section>
  );
}
