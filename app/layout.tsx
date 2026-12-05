import type { Metadata, Viewport } from "next";
import { Epilogue, Inter } from "next/font/google";
import { church, event } from "@/lib/event";
import "./globals.css";

// Same pairing as gbiscc.org.
const epilogue = Epilogue({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-epilogue" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  metadataBase: new URL(event.url),
  title: `Pendaftaran ${event.title} | ${church.name}`,
  description: `Daftar ${event.title}, ${event.date} di ${event.venue}. Pilih jam ibadah, lihat sisa kuota, dan cek pendaftaran Anda.`,
  openGraph: { type: "website", locale: "id_ID", siteName: church.name },
};

export const viewport: Viewport = { themeColor: "#071225" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${epilogue.variable} ${inter.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only z-50 rounded-xl bg-gold px-4 py-2 text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:inline-flex focus:min-h-11 focus:items-center"
        >
          Langsung ke konten
        </a>
        {children}
      </body>
    </html>
  );
}
