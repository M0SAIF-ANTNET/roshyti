'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * The signature illustration.
 *
 * A prescription sheet above, a pharmacy network below, and both resolving into
 * one plan card at the bottom. Drawn as vector layers in the brand palette:
 *   - atmosphere (low-opacity ellipses, one mint glow)
 *   - the sheet, cream, ruled, dissolving at its lower edge
 *   - the network: nine pharmacy crosses and the arcs that feed the plan
 *   - the plan card: the only place a check mark appears
 *
 * Two compositions, not one crop: a wide stage for >=768px and a tall stage for
 * phones, because a 1440-wide drawing squeezed into 360 loses the whole network.
 * Motion is slow and physical and stops under prefers-reduced-motion.
 */

const INK = '#0a1a16';
const INK_800 = '#0e2a22';
const INK_700 = '#123a30';
const CREAM = '#f6f1e6';
const MINT = '#2fd6a3';
const MINT_DEEP = '#17a99b';
const AMBER = '#e3a03c';

function PharmacyNode({
  x,
  y,
  scale = 1,
  delay = 0,
  tone = 'mint',
}: {
  x: number;
  y: number;
  scale?: number;
  delay?: number;
  tone?: 'mint' | 'cream' | 'amber';
}) {
  const color = tone === 'amber' ? AMBER : tone === 'cream' ? CREAM : MINT;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle r="26" fill={color} opacity="0.06" />
      <circle r="15" fill={color} opacity="0.1" />
      <g className="rx-pulse" style={{ animationDelay: `${delay}s` }}>
        <rect x="-7" y="-7" width="14" height="14" rx="4" fill={INK} stroke={color} strokeWidth="1.4" />
        <path d="M-3.4 0h6.8M0 -3.4v6.8" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Motes({ seed }: { seed: string }) {
  const motes = [
    [120, 300, 2.2, 0],
    [310, 180, 1.6, 3.5],
    [980, 240, 2, 1.2],
    [1180, 420, 1.5, 5],
    [240, 640, 1.8, 2.4],
    [1090, 690, 2.4, 7],
    [560, 720, 1.4, 4.2],
    [880, 560, 1.7, 6.1],
  ] as const;
  return (
    <g fill={CREAM}>
      {motes.map(([x, y, r, delay], index) => (
        <circle
          key={`${seed}-${index}`}
          cx={x}
          cy={y}
          r={r}
          className="rx-drift"
          opacity="0.28"
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
    </g>
  );
}

/** The prescription sheet: cream, ruled, with a fold and a dissolving foot. */
function PrescriptionSheet({ x, y, width, height, scale = 1 }: { x: number; y: number; width: number; height: number; scale?: number }) {
  const pad = width * 0.11;
  const lines = [0.94, 0.82, 0.88, 0.7, 0.9, 0.62];
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* shadow + stamp behind the sheet */}
      <ellipse cx="0" cy={height * 0.5} rx={width * 0.72} ry={height * 0.5} fill={INK} opacity="0.55" />
      <circle cx={width * 0.2} cy={height * 0.22} r={width * 0.4} fill="none" stroke={MINT} strokeWidth="1" opacity="0.18" />
      <circle cx={width * 0.2} cy={height * 0.22} r={width * 0.3} fill="none" stroke={MINT} strokeWidth="0.8" opacity="0.12" />

      <g className="rx-breathe">
        <rect x={-width / 2} y={-height / 2} width={width} height={height} rx="6" fill={CREAM} />
        {/* fold: a slightly darker plane at the top so the sheet reads as paper */}
        <path d={`M${-width / 2} ${-height / 2 + 3} h${width}`} stroke="#ded5c2" strokeWidth="1.5" />

        {/* letterhead: mark + a rule */}
        <g transform={`translate(${-width / 2 + pad} ${-height / 2 + pad})`}>
          <path d={`M0 0h${width * 0.16}`} stroke={INK_800} strokeWidth="2.6" strokeLinecap="round" />
          <path d={`M0 6.5h${width * 0.1}`} stroke={INK_800} strokeWidth="2.6" strokeLinecap="round" opacity="0.45" />
          <path
            d={`M${width * 0.2} -4 l${width * 0.03} ${width * 0.03} l${width * 0.055} ${-width * 0.07}`}
            stroke={MINT_DEEP}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>

        {/* ruled body, then two prescription rows */}
        <g stroke={INK} strokeWidth="1.6" strokeLinecap="round" opacity="0.5">
          {lines.map((ratio, index) => (
            <path
              key={index}
              d={`M${-width / 2 + pad} ${-height / 2 + pad + 34 + index * 13} h${(width - pad * 2) * ratio}`}
              opacity={1 - index * 0.07}
            />
          ))}
        </g>

        <g transform={`translate(${-width / 2 + pad} ${-height * 0.06})`}>
          {[0, 1].map((row) => (
            <g key={row} transform={`translate(0 ${row * 26})`}>
              <circle cx="4" cy="0" r="3.4" fill={MINT_DEEP} opacity={row === 0 ? 0.9 : 0.45} />
              <path d={`M16 -3h${width * 0.34}`} stroke={INK} strokeWidth="2" strokeLinecap="round" opacity="0.62" />
              <path d={`M16 5h${width * 0.2}`} stroke={INK} strokeWidth="1.4" strokeLinecap="round" opacity="0.32" />
              <path d={`M${width * 0.56} -3h${width * 0.12}`} stroke={AMBER} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
            </g>
          ))}
        </g>

        {/* signature */}
        <path
          d={`M${-width / 2 + pad} ${height / 2 - pad} c 18 -12, 26 8, 44 -2 s 22 -10, 36 2`}
          stroke={INK_800}
          strokeWidth="1.6"
          fill="none"
          opacity="0.4"
          strokeLinecap="round"
        />

        {/* the sheet dissolves at its foot: a cream-to-ink gradient block */}
        <rect x={-width / 2} y={height / 2 - 26} width={width} height="26" rx="4" fill="url(#rx-fade)" />
      </g>
    </g>
  );
}

/** The plan: one cream card, three rows, one check. The destination of the whole drawing. */
function PlanCard({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="30" rx="132" ry="26" fill={INK} opacity="0.7" />
      <rect x="-120" y="-58" width="240" height="116" rx="10" fill={CREAM} />
      <g stroke={INK} strokeWidth="2.2" strokeLinecap="round" opacity="0.55">
        <path d="M-96 -30h72" />
        <path d="M-96 -14h44" />
        <path d="M-96 16h58" />
      </g>
      <path d="M-96 2h96" stroke="#ded5c2" strokeWidth="1" />
      <g transform="translate(64 -18)">
        <circle r="17" fill={MINT_DEEP} />
        <path d="M-7 0l5 5 9.5 -10.5" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M56 22h40" stroke={AMBER} strokeWidth="2.6" strokeLinecap="round" />
    </g>
  );
}

export function HeroArt({ className }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  /* The plate is composed for a 1440x900 stage: the words live in the quiet
     third on the reading-start side, the story (sheet, network, plan) sits in
     the two-thirds opposite. Mirroring the whole group in RTL keeps that
     relationship without redrawing it. */
  const focal = 1030;

  const nodes = [
    { x: 806, y: 596, s: 0.85, d: 0.4, tone: 'mint' as const },
    { x: 910, y: 552, s: 1, d: 1.6, tone: 'cream' as const },
    { x: 1006, y: 604, s: 0.8, d: 2.8, tone: 'mint' as const },
    { x: 1118, y: 560, s: 0.95, d: 0.9, tone: 'mint' as const },
    { x: 1220, y: 608, s: 0.85, d: 2.1, tone: 'mint' as const },
    { x: 1322, y: 568, s: 0.75, d: 3.4, tone: 'amber' as const },
    { x: 866, y: 674, s: 0.7, d: 1.1, tone: 'mint' as const },
    { x: 1190, y: 680, s: 0.72, d: 2.6, tone: 'cream' as const },
    { x: 1030, y: 636, s: 1.1, d: 0.2, tone: 'mint' as const },
  ];

  return (
    <svg
      className={cn('h-full w-full', className)}
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      role="presentation"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={INK} />
          <stop offset="56%" stopColor="#0b1f1a" />
          <stop offset="100%" stopColor={INK_800} />
        </linearGradient>
        <linearGradient id="rx-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CREAM} stopOpacity="0" />
          <stop offset="100%" stopColor={CREAM} stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id={`${uid}-glow`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={MINT} stopOpacity="0.16" />
          <stop offset="100%" stopColor={MINT} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${uid}-horizon`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={MINT} stopOpacity="0" />
          <stop offset="35%" stopColor={MINT} stopOpacity="0.3" />
          <stop offset="75%" stopColor={MINT} stopOpacity="0.22" />
          <stop offset="100%" stopColor={MINT} stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${uid}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={MINT} stopOpacity="0.1" />
          <stop offset="100%" stopColor={MINT} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* atmosphere: quiet on the words side, denser behind the story */}
      <rect width="1440" height="900" fill={`url(#${uid}-sky)`} />
      <g opacity="0.55">
        <ellipse cx="1080" cy="120" rx="460" ry="110" fill={INK_700} opacity="0.34" />
        <ellipse cx="300" cy="90" rx="420" ry="96" fill={INK_700} opacity="0.2" />
        <ellipse cx="1180" cy="330" rx="300" ry="70" fill={INK_800} opacity="0.6" />
        <ellipse cx="140" cy="470" rx="280" ry="56" fill={INK_800} opacity="0.4" />
        <ellipse cx="620" cy="250" rx="260" ry="60" fill={INK_800} opacity="0.35" />
      </g>
      <circle cx={focal} cy="700" r="380" fill={`url(#${uid}-halo)`} className="rx-glow" />

      {/* horizon: the sheet's world above, the network's world below */}
      <rect x="700" y="514" width="740" height="1" fill={`url(#${uid}-horizon)`} />
      <rect x="760" y="486" width="620" height="28" fill={`url(#${uid}-glow)`} opacity="0.45" />

      <Motes seed={uid} />

      <PrescriptionSheet x={focal} y={318} width={238} height={298} />

      {/* the network: arcs from each pharmacy into the plan */}
      <g stroke={MINT} strokeWidth="1.1" fill="none" opacity="0.4">
        {nodes.map((node, index) => (
          <path
            key={`arc-${index}`}
            d={`M${node.x} ${node.y} C ${node.x} ${node.y + 40}, ${focal + (node.x - focal) * 0.34} 712, ${focal} 734`}
            className="rx-draw"
            style={{ ['--dash' as string]: '420', animationDelay: `${0.4 + index * 0.12}s` }}
          />
        ))}
      </g>

      {nodes.map((node, index) => (
        <PharmacyNode key={`node-${index}`} x={node.x} y={node.y} scale={node.s} delay={node.d} tone={node.tone} />
      ))}

      {/* settle the lower edge into the page, behind the plan card */}
      <rect x="0" y="742" width="1440" height="158" fill={`url(#${uid}-sky)`} opacity="0.45" />

      <PlanCard x={focal} y={774} scale={0.88} />
    </svg>
  );
}

/** Phone composition: same three movements stacked in a narrow column. */
export function HeroArtMobile({ className }: { className?: string }) {
  const nodes = [
    { x: 96, y: 470, s: 0.7, d: 0.6, tone: 'mint' as const },
    { x: 210, y: 500, s: 0.85, d: 1.8, tone: 'cream' as const },
    { x: 324, y: 466, s: 0.7, d: 3, tone: 'amber' as const },
    { x: 152, y: 552, s: 0.62, d: 2.2, tone: 'mint' as const },
    { x: 268, y: 556, s: 0.66, d: 1.2, tone: 'mint' as const },
    { x: 210, y: 522, s: 0.95, d: 0.2, tone: 'mint' as const },
  ];
  return (
    <svg
      className={cn('h-full w-full', className)}
      viewBox="0 0 420 720"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      role="presentation"
    >
      <defs>
        <linearGradient id="rx-sky-m" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={INK} />
          <stop offset="60%" stopColor="#0b1f1a" />
          <stop offset="100%" stopColor={INK_800} />
        </linearGradient>
        <linearGradient id="rx-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CREAM} stopOpacity="0" />
          <stop offset="100%" stopColor={CREAM} stopOpacity="0.14" />
        </linearGradient>
        <radialGradient id="rx-halo-m" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={MINT} stopOpacity="0.12" />
          <stop offset="100%" stopColor={MINT} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="420" height="720" fill="url(#rx-sky-m)" />
      <ellipse cx="80" cy="90" rx="240" ry="70" fill={INK_700} opacity="0.3" />
      <ellipse cx="360" cy="170" rx="200" ry="60" fill={INK_700} opacity="0.24" />
      <circle cx="210" cy="520" r="200" fill="url(#rx-halo-m)" className="rx-glow" />

      <rect x="0" y="404" width="420" height="1" fill={MINT} opacity="0.2" />

      <PrescriptionSheet x={210} y={228} width={188} height={232} />

      <g stroke={MINT} strokeWidth="1" fill="none" opacity="0.4">
        {nodes.map((node, index) => (
          <path
            key={`m-arc-${index}`}
            d={`M${node.x} ${node.y} C ${node.x} ${node.y + 26}, ${210 + (node.x - 210) * 0.3} 600, 210 616`}
            className="rx-draw"
            style={{ ['--dash' as string]: '260', animationDelay: `${0.3 + index * 0.14}s` }}
          />
        ))}
      </g>

      {nodes.map((node, index) => (
        <PharmacyNode key={`m-node-${index}`} x={node.x} y={node.y} scale={node.s} delay={node.d} tone={node.tone} />
      ))}

      <PlanCard x={210} y={654} scale={0.72} />
      <rect x="0" y="600" width="420" height="120" fill="url(#rx-sky-m)" opacity="0.5" />
    </svg>
  );
}

/** Two compositions, one component: the caller gets the right one per breakpoint. */
export function HeroArtResponsive() {
  return (
    <>
      <div className="absolute inset-0 hidden lg:block">
        <HeroArt />
      </div>
      <div className="absolute inset-0 lg:hidden">
        <HeroArtMobile />
      </div>
    </>
  );
}
