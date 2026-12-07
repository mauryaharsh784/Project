import { motion, useReducedMotion } from "framer-motion";

const SHIELD = "M200 30 L340 85 V215 C340 310 280 380 200 425 C120 380 60 310 60 215 V85 Z";

/** Threats drift in from outside and dissolve at the shield's edge. */
const THREATS = [
  { x: 14, y: 120, tx: 70, ty: 30, delay: 0 },
  { x: 388, y: 170, tx: -64, ty: 18, delay: 1.1 },
  { x: 40, y: 330, tx: 62, ty: -34, delay: 2.2 },
  { x: 372, y: 360, tx: -58, ty: -40, delay: 3.1 },
  { x: 200, y: 4, tx: 0, ty: 52, delay: 1.7 },
];

export function ShieldHero({ className }: { className?: string }) {
  const still = useReducedMotion();
  return (
    <svg viewBox="0 0 400 460" className={className} role="img" aria-label="A glowing shield scanning for and blocking threats">
      <defs>
        <linearGradient id="sh-stroke" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#2F6BFF" /><stop offset="1" stopColor="#22D3EE" /></linearGradient>
        <linearGradient id="sh-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#2F6BFF" stopOpacity=".28" /><stop offset="1" stopColor="#050B1F" stopOpacity=".6" /></linearGradient>
        <linearGradient id="sh-scan" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#22D3EE" stopOpacity="0" /><stop offset="1" stopColor="#22D3EE" stopOpacity=".5" /></linearGradient>
        <radialGradient id="sh-halo" cx=".5" cy=".5" r=".5"><stop stopColor="#2F6BFF" stopOpacity=".5" /><stop offset="1" stopColor="#2F6BFF" stopOpacity="0" /></radialGradient>
        <clipPath id="sh-clip"><path d={SHIELD} /></clipPath>
        <filter id="sh-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>

      <circle cx="200" cy="228" r="200" fill="url(#sh-halo)" />
      <motion.g style={{ originX: "200px", originY: "228px" }} animate={still ? undefined : { rotate: 360 }} transition={{ duration: 60, ease: "linear", repeat: Infinity }}>
        <circle cx="200" cy="228" r="190" fill="none" stroke="#2A3F7C" strokeWidth="1" strokeDasharray="2 10" />
        <circle cx="200" cy="228" r="168" fill="none" stroke="#22D3EE" strokeOpacity=".25" strokeWidth="1" strokeDasharray="60 120" />
      </motion.g>

      <path d={SHIELD} fill="url(#sh-fill)" stroke="url(#sh-stroke)" strokeWidth="5" strokeLinejoin="round" filter="url(#sh-glow)" />
      <g clipPath="url(#sh-clip)">
        <g stroke="#2F6BFF" strokeOpacity=".22"><path d="M60 140h280M60 200h280M60 260h280M60 320h280M60 380h280M120 30v400M200 30v400M280 30v400" /></g>
        {!still && (
          <motion.g initial={{ y: -80 }} animate={{ y: 440 }} transition={{ duration: 3.6, ease: "linear", repeat: Infinity, repeatDelay: 0.6 }}>
            <rect x="40" y="0" width="320" height="70" fill="url(#sh-scan)" />
            <rect x="40" y="68" width="320" height="2.5" fill="#22D3EE" />
          </motion.g>
        )}
      </g>

      <motion.path d="m138 232 42 42 86-96" fill="none" stroke="#E8EFFF" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" filter="url(#sh-glow)"
        initial={still ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 1.1, delay: 0.5, ease: "easeOut" }} />

      {!still && THREATS.map((t, i) => (
        <motion.g key={i} initial={{ x: t.x, y: t.y, opacity: 0 }} animate={{ x: [t.x, t.x + t.tx], y: [t.y, t.y + t.ty], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 3.4, delay: t.delay, repeat: Infinity, repeatDelay: 1.2, ease: "easeIn", times: [0, 0.15, 0.85, 1] }}>
          <circle r="9" fill="#FF6B88" fillOpacity=".22" /><circle r="4" fill="#FF6B88" />
        </motion.g>
      ))}
    </svg>
  );
}
