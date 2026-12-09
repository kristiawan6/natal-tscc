import { event } from "@/lib/event";
import type { Registration } from "@/lib/rules";

/*
 * Admin downloads. One row per person (that is what ushers count), the registration's details next to each name.
 * The libraries load on click only. Text goes in as string cells, so nothing a visitor typed can run as an Excel formula.
 */

/** checkins: name -> time the usher ticked it at the door. */
export type AdminRow = Registration & { ticket: string; checkins: Record<string, string>; createdAt: string; updatedAt: string };

/** When `name` was ticked, if it was. Own keys only: a name like "constructor" is not a ticked person. */
export const tickedAt = (r: AdminRow, name: string) => (Object.hasOwn(r.checkins, name) ? r.checkins[name] : undefined);
const arrived = (r: AdminRow, name: string) => (tickedAt(r, name) ? fmtTime(tickedAt(r, name)!) : "");

export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

const fileName = (ext: string) => `pendaftaran-natal-${new Date().toISOString().slice(0, 10)}.${ext}`;

export async function toExcel(rows: AdminRow[]) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const head = ["No", "Nama Jemaat", "Hadir", "Jam", "Ibadah", "No HP", "Email", "Jumlah dalam Pendaftaran", "Waktu Daftar"];
  let no = 0;
  const data = [
    head.map((value) => ({ value, fontWeight: "bold" as const })),
    ...rows.flatMap((r) =>
      r.names.map((name) => [
        { value: ++no },
        { value: name },
        { value: arrived(r, name) },
        { value: `${r.service.time} WIB` },
        { value: r.service.name },
        { value: r.phone },
        { value: r.email ?? "" },
        { value: r.names.length },
        { value: fmtTime(r.createdAt) },
      ]),
    ),
  ];
  await writeExcelFile(data, {
    sheet: "Pendaftar",
    stickyRowsCount: 1,
    columns: [{ width: 6 }, { width: 32 }, { width: 16 }, { width: 11 }, { width: 16 }, { width: 16 }, { width: 32 }, { width: 12 }, { width: 16 }],
  }).toFile(fileName("xlsx"));
}

/** A4 landscape; each registration's HP, email, time and date span its names, a line between registrations. */
export async function toPdf(rows: AdminRow[], subtitle: string) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const navy: [number, number, number] = [13, 29, 58];

  doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...navy).text(`Daftar Pendaftar ${event.title}`, 40, 44);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(90).text(subtitle, 40, 62);

  let no = 0;
  const body = rows.flatMap((r) =>
    r.names.map((name, j) => {
      const first = j === 0;
      const span = { rowSpan: r.names.length, styles: { valign: "top" as const } };
      return [
        String(++no),
        name,
        arrived(r, name),
        ...(first
          ? [
              { content: `${r.service.time} WIB`, ...span, styles: { ...span.styles, fontStyle: "bold" as const } },
              { content: r.phone, ...span },
              { content: r.email ?? "", ...span },
              { content: fmtTime(r.createdAt), ...span },
            ]
          : []),
      ];
    }),
  );

  autoTable(doc, {
    startY: 78,
    head: [["No", "Nama Jemaat", "Hadir", "Jam", "No HP", "Email", "Waktu Daftar"]],
    body,
    theme: "plain",
    styles: { fontSize: 10, cellPadding: { top: 5, bottom: 5, left: 6, right: 6 }, lineColor: [190, 196, 208], textColor: 20 },
    headStyles: { fillColor: navy, textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 34, textColor: 110 }, 2: { cellWidth: 78 }, 3: { cellWidth: 60 }, 4: { cellWidth: 100 }, 6: { cellWidth: 90 } },
    // A registration's first row carries all seven cells: draw the group line above it (spanned cells included).
    didParseCell: (d) => {
      if (d.section === "body" && (d.row.raw as unknown[]).length > 3) d.cell.styles.lineWidth = { top: 0.75 };
    },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(9).setTextColor(130).text(`Halaman ${page}`, doc.internal.pageSize.getWidth() - 40, doc.internal.pageSize.getHeight() - 20, { align: "right" });
    },
  });
  doc.save(fileName("pdf"));
}
