"use client";

import Image from "next/image";
import { Snowflake } from "lucide-react";
import { motion } from "motion/react";
import { church, event } from "@/lib/event";

const control = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 font-semibold transition-[color,background-color,border-color,translate] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60";
export const btn = {
  gold: `${control} bg-gold text-ink hover:bg-gold-hi`,
  outline: `${control} border border-white/30 text-white hover:border-gold hover:text-gold-hi`,
  danger: `${control} border border-red-400/50 text-red-200 hover:bg-red-500/10`,
  quiet: `${control} bg-white/10 text-white hover:bg-white/15`,
  red: `${control} bg-red-600 text-white hover:bg-red-500`,
  ink: `${control} bg-ink text-white hover:bg-navy`, // on white (the ticket)
};

const ease = [0.16, 1, 0.3, 1] as const;

/** Church names, two lines on phones. */
const ChurchNames = ({ stacked = false }: { stacked?: boolean }) => (
  <>
    Tamini Square City Church <span className={stacked ? "block" : "block sm:inline"}>&amp; Soho City Church</span>
  </>
);

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <Image src="/scc-mark.png" alt="" width={225} height={256} style={{ width: 26, height: "auto" }} />
      <span className="text-left leading-tight">
        <span className="block font-display text-base font-extrabold tracking-tight text-white">{church.short}</span>
        <span className="block text-[0.8125rem] text-white/70"><ChurchNames stacked /></span>
      </span>
    </span>
  );
}

/** Big animated brand: the mark swings in and catches a gold glint now and then, the name rises after it. */
export function Header({ onHome }: { onHome: () => void }) {
  return (
    <header className="relative z-10 px-5 pt-6">
      <div className="mx-auto max-w-5xl">
        <motion.button
          type="button"
          onClick={onHome}
          aria-label="Beranda"
          initial="hidden"
          animate="show"
          whileHover="hover"
          className="flex min-h-11 items-center gap-3.5 rounded-xl text-left sm:gap-4"
        >
          <motion.span
            className="relative block w-11 shrink-0 sm:w-14"
            variants={{
              hidden: { opacity: 0, scale: 0.6, rotate: -14 },
              show: { opacity: 1, scale: 1, rotate: 0, transition: { type: "spring", stiffness: 160, damping: 14 } },
              hover: { rotate: -6, scale: 1.06, transition: { type: "spring", stiffness: 300, damping: 12 } },
            }}
          >
            <Image src="/scc-mark.png" alt="" width={225} height={256} priority sizes="56px" style={{ width: "100%", height: "auto" }} />
            <span className="glint absolute inset-0" />
          </motion.span>
          <span className="leading-tight">
            <span className="block overflow-hidden pb-0.5">
              <motion.span
                className="block font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
                variants={{ hidden: { y: "110%" }, show: { y: 0, transition: { duration: 0.8, ease, delay: 0.15 } } }}
              >
                {church.short}
              </motion.span>
            </span>
            <motion.span
              className="mt-0.5 block text-sm text-white/75 sm:text-[0.9375rem]"
              variants={{ hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0, transition: { duration: 0.7, ease, delay: 0.35 } } }}
            >
              <ChurchNames />
            </motion.span>
          </span>
        </motion.button>
      </div>
    </header>
  );
}

/** Deterministic pseudo-random (mulberry32), so server and browser render the same flakes. */
function rand(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r = rand(1224);
const FLAKES = Array.from({ length: 28 }, () => ({
  left: (r() * 100).toFixed(2),
  top: (r() * 100).toFixed(2),
  size: Math.round(9 + r() * 13),
  dur: (16 + r() * 18).toFixed(1),
  delay: (-r() * 34).toFixed(1),
  drift: Math.round((r() - 0.5) * 120),
  spin: r() > 0.5 ? 200 : -200,
  opacity: (0.25 + r() * 0.4).toFixed(2),
}));

/** Night sky with stars and thin falling snowflakes behind the whole page (half of them on phones). */
export function Scene() {
  return (
    <div aria-hidden="true" className="sky pointer-events-none fixed inset-0 overflow-hidden">
      <div className="stars" />
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className={`flake ${i % 2 ? "max-sm:hidden" : ""}`}
          style={{ left: `${f.left}%`, opacity: f.opacity, "--y": `${f.top}%`, "--d": `${f.dur}s`, "--delay": `${f.delay}s`, "--x": `${f.drift}px`, "--r": `${f.spin}deg` } as React.CSSProperties}
        >
          <Snowflake strokeWidth={1} style={{ width: f.size, height: f.size }} />
        </span>
      ))}
    </div>
  );
}

/** Snowy village with a lit church and a Christmas tree. Sits in the page flow. */
export function Village({ src, className = "" }: { src?: string; className?: string }) {
  if (src) {
    return (
      <div aria-hidden="true" className={`fade-edges pointer-events-none relative h-[clamp(16rem,42vw,36rem)] ${className}`}>
        <Image src={src} alt="" fill sizes="100vw" className="object-cover object-bottom" />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className={`pointer-events-none ${className}`}>
      <svg className="block h-56 w-full sm:h-80" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice">
        <defs>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#ffcf6e" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffcf6e" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="snowGround" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dfe8f5" />
            <stop offset="1" stopColor="#8fa3c4" />
          </linearGradient>
        </defs>
        <ellipse cx="600" cy="190" rx="260" ry="120" fill="url(#glow)" />
        {/* far trees */}
        <g fill="#0f2242">
          {[40, 110, 170, 240, 900, 960, 1030, 1100, 1160].map((x, i) => (
            <path key={x} d={`M${x} ${230 - (i % 3) * 18} l-34 70 h68 z M${x} ${200 - (i % 3) * 18} l-26 52 h52 z`} />
          ))}
        </g>
        {/* church */}
        <g>
          <rect x="520" y="170" width="160" height="110" fill="#1b2b4a" />
          <path d="M505 175 L600 110 L695 175 Z" fill="#22355a" />
          <path d="M505 175 L600 110 L695 175" fill="none" stroke="#e8eef8" strokeWidth="6" strokeLinejoin="round" />
          <rect x="575" y="70" width="50" height="110" fill="#22355a" />
          <path d="M568 74 L600 22 L632 74 Z" fill="#2a3f66" stroke="#e8eef8" strokeWidth="4" />
          <path d="M600 0 v22 M591 8 h18" stroke="#ffd47a" strokeWidth="4" strokeLinecap="round" />
          <rect x="590" y="95" width="20" height="30" rx="10" fill="#ffd47a" />
          <rect x="535" y="195" width="22" height="36" rx="11" fill="#ffc861" />
          <rect x="643" y="195" width="22" height="36" rx="11" fill="#ffc861" />
          <rect x="582" y="215" width="36" height="65" rx="18" fill="#ffb948" />
        </g>
        {/* christmas tree with lights */}
        <g>
          <path d="M330 120 l-60 120 h120 z M330 90 l-45 90 h90 z" fill="#123527" />
          <path d="M330 80 l5 10 h10 l-8 7 3 10 -10 -6 -10 6 3 -10 -8 -7 h10 z" fill="#ffd47a" />
          {[[310, 150], [350, 170], [300, 200], [340, 215], [370, 230], [320, 235], [330, 125]].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="3.5" fill="#ffd47a" />
          ))}
        </g>
        {/* near trees */}
        <g fill="#0a1a33">
          {[20, 440, 760, 820, 1180].map((x) => (
            <path key={x} d={`M${x} 200 l-40 90 h80 z M${x} 170 l-30 64 h60 z`} />
          ))}
        </g>
        <path d="M0 275 Q300 250 600 272 T1200 268 V320 H0 Z" fill="url(#snowGround)" />
      </svg>
    </div>
  );
}

export function Footer() {
  const year = event.date.match(/\d{4}/)?.[0];
  const link = "underline-offset-4 hover:text-gold-hi hover:underline";
  return (
    <footer className="relative z-10 border-t border-white/10 bg-night px-5">
      <div className="mx-auto grid max-w-5xl gap-8 py-12 text-sm leading-relaxed text-white/70 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs">Melayani dengan kasih, merayakan dengan sukacita.</p>
        </div>
        {church.locations.map((l) => (
          <div key={l.name}>
            <h2 className="font-semibold text-white">{l.name}</h2>
            <address className="mt-2 not-italic">
              {l.address.map((line) => (
                <span key={line} className="block">{line}</span>
              ))}
            </address>
          </div>
        ))}
        <div>
          <h2 className="font-semibold text-white">Ikuti Kami</h2>
          <ul className="mt-2 space-y-1">
            {church.locations.map((l) => (
              <li key={l.name}><a className={link} href={l.instagram.url} target="_blank" rel="noopener noreferrer">Instagram {l.instagram.handle}</a></li>
            ))}
            <li><a className={link} href={church.youtube} target="_blank" rel="noopener noreferrer">YouTube GBI Soho Pancoran</a></li>
            <li><a className={link} href={church.url}>gbiscc.org</a></li>
          </ul>
        </div>
      </div>
      <p className="mx-auto max-w-5xl border-t border-white/10 py-5 text-xs text-white/60">
        © {year} {church.name}, Rayon 1i
      </p>
    </footer>
  );
}
