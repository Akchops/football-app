import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { m, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { POSITIONS_BY_GROUP, POSITION_GROUP_LABEL, type PositionGroup } from '../types';
import { springs } from '../lib/motion';
import { Crest, isCrest } from './Crest';

/* The drawn parts of the setup screens: the ball, the pitch, the progress line,
   the player card that fills in as answers arrive. Only transforms and clip-paths
   move, so it stays smooth on a modest phone. */

/** The night-pitch look covers the whole page behind the screen, not just the column. */
export function useNightShell() {
  useEffect(() => {
    document.documentElement.classList.add('ob-active');
    return () => document.documentElement.classList.remove('ob-active');
  }, []);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/* ---------- headline ---------- */

/** A headline whose words rise out from behind a mask, line by line. Lines split on "|". */
export function Rise({ children, big }: { children: string; big?: boolean }) {
  const lines = children.split('|');
  let n = 0;
  return (
    <h1 className="ob-title" aria-label={lines.join(' ')}>
      {lines.map((line, li) => (
        <span className={big && li === lines.length - 1 ? 'ob-line huge' : 'ob-line'} key={li} aria-hidden="true">
          {line.split(' ').map((word) => (
            <span className="ob-word" key={n}>
              <m.span
                className="ob-word-in"
                initial={{ y: '112%', rotate: 5 }}
                animate={{ y: '0%', rotate: 0 }}
                transition={{ ...springs.smooth, delay: 0.06 + n++ * 0.07 }}
              >
                {word}
              </m.span>
            </span>
          ))}
        </span>
      ))}
    </h1>
  );
}

/* ---------- the ball ---------- */

const BALL_C = 120;
const BALL_R = 112;

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * A real football: a truncated icosahedron (twelve dark pentagons, twenty chalk hexagons),
 * worked out once from its corners, turned so a pentagon faces you a little off-centre,
 * and drawn with every seam bent onto the sphere. Nothing here is a picture.
 */
const BALL = (() => {
  const phi = (1 + Math.sqrt(5)) / 2;
  const ico: V3[] = [];
  for (const a of [-1, 1]) for (const b of [-phi, phi]) ico.push([0, a, b], [a, b, 0], [b, 0, a]);
  const near = (i: number, j: number) => {
    const d = Math.hypot(ico[i][0] - ico[j][0], ico[i][1] - ico[j][1], ico[i][2] - ico[j][2]);
    return Math.abs(d - 2) < 0.01;
  };
  const third = (a: V3, b: V3) => lerp(a, b, 1 / 3);

  const pentagons: V3[][] = ico.map((a, i) => {
    const pts = ico.flatMap((b, j) => (j !== i && near(i, j) ? [third(a, b)] : []));
    const axis = norm(a);
    const e1 = norm(cross(axis, [0.31, 0.57, 0.77]));
    const e2 = cross(axis, e1);
    return pts.sort((p, q) => Math.atan2(dot(p, e2), dot(p, e1)) - Math.atan2(dot(q, e2), dot(q, e1)));
  });
  const hexagons: V3[][] = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if (near(i, j) && near(j, k) && near(i, k)) {
      const [a, b, c] = [ico[i], ico[j], ico[k]];
      hexagons.push([third(a, b), third(b, a), third(b, c), third(c, b), third(c, a), third(a, c)]);
    }
  }

  // Turn the ball: the first pentagon to face us, then a small tip and twist.
  const zAxis = norm(ico[0]);
  const xAxis = norm(cross(zAxis, [0.2, 1, 0.1]));
  const yAxis = cross(zAxis, xAxis);
  const tilt = (q: V3): V3 => {
    const ax = -0.34;
    const ay = 0.3;
    const y1 = q[1] * Math.cos(ax) - q[2] * Math.sin(ax);
    const z1 = q[1] * Math.sin(ax) + q[2] * Math.cos(ax);
    const x2 = q[0] * Math.cos(ay) + z1 * Math.sin(ay);
    const z2 = -q[0] * Math.sin(ay) + z1 * Math.cos(ay);
    return [x2, y1, z2];
  };
  const place = (p: V3): V3 => tilt(norm([dot(p, xAxis), dot(p, yAxis), dot(p, zAxis)]));

  const draw = (face: V3[]) => {
    const placed = face.map(place);
    if (Math.max(...placed.map((q) => q[2])) < 0.02) return '';
    const out: string[] = [];
    const N = 6;
    for (let i = 0; i < face.length; i++) {
      for (let s = 0; s < N; s++) {
        const q = place(lerp(face[i], face[(i + 1) % face.length], s / N));
        let x = q[0];
        let y = q[1];
        if (q[2] < 0) {
          const l = Math.hypot(x, y) || 1;
          x /= l;
          y /= l;
        }
        out.push(`${(BALL_C + BALL_R * x).toFixed(1)} ${(BALL_C - BALL_R * y).toFixed(1)}`);
      }
    }
    return `M${out.join(' L')} Z`;
  };

  return {
    pentagons: pentagons.map(draw).filter(Boolean).join(' '),
    hexagons: hexagons.map(draw).filter(Boolean),
  };
})();

export function FacetedBall() {
  const uid = useId().replace(/:/g, '');
  const clip = `ob-clip-${uid}`;
  const shade = `ob-shade-${uid}`;
  return (
    <svg className="ob-ball" viewBox="0 0 240 240" aria-hidden="true">
      <defs>
        <clipPath id={clip}><circle cx={BALL_C} cy={BALL_C} r={BALL_R} /></clipPath>
        <mask id={shade}>
          <rect width="240" height="240" fill="#fff" />
          <circle cx="96" cy="92" r="108" fill="#000" />
        </mask>
      </defs>
      <circle cx={BALL_C} cy={BALL_C} r={BALL_R} fill="#eef3ea" />
      <g clipPath={`url(#${clip})`} stroke="#07140d" strokeWidth="3.6" strokeLinejoin="round">
        {BALL.hexagons.map((d, i) => <path key={i} d={d} fill="#eef3ea" />)}
        <path d={BALL.pentagons} fill="#07140d" />
        <circle cx={BALL_C} cy={BALL_C} r={BALL_R} fill="rgba(7,20,13,0.22)" stroke="none" mask={`url(#${shade})`} />
      </g>
      <circle cx={BALL_C} cy={BALL_C} r={BALL_R - 1.8} fill="none" stroke="#07140d" strokeWidth="3.6" />
    </svg>
  );
}

/**
 * The first screen's picture: a ball on the centre spot of a pitch cut off by
 * the edge of the phone. It follows a finger or the tilt of the phone.
 * Nothing leaves the device: this only reads the pointer and the motion sensor.
 */
export function HeroArt() {
  const reduced = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 110, damping: 16, mass: 0.6 });
  const sy = useSpring(py, { stiffness: 110, damping: 16, mass: 0.6 });
  const ballX = useTransform(sx, (v) => v * 18);
  const ballY = useTransform(sy, (v) => v * 14);
  const ballRot = useTransform(sx, (v) => v * 34);
  const lineX = useTransform(sx, (v) => v * -10);
  const lineY = useTransform(sy, (v) => v * -8);

  useEffect(() => {
    if (reduced) return;
    const onMove = (e: PointerEvent) => {
      px.set(clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1));
      py.set(clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1));
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      px.set(clamp(e.gamma / 24, -1, 1));
      py.set(clamp((e.beta - 50) / 24, -1, 1));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('deviceorientation', onTilt, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('deviceorientation', onTilt);
    };
  }, [reduced, px, py]);

  return (
    <div className="ob-hero" aria-hidden="true">
      <m.svg
        className="ob-hero-lines"
        viewBox="0 0 400 400"
        style={{ x: lineX, y: lineY }}
        initial={{ clipPath: 'inset(100% 0 0 0)' }}
        animate={{ clipPath: 'inset(0% 0 0 0)' }}
        transition={{ ...springs.smooth, delay: 0.25 }}
      >
        <circle cx="200" cy="200" r="168" />
        <line x1="-40" y1="200" x2="440" y2="200" />
        <circle className="spot" cx="200" cy="200" r="5" />
        <path d="M200 -10 V32 M200 368 V410" />
      </m.svg>
      <m.div
        className="ob-hero-ball"
        initial={{ y: '-70%', rotate: -140, scale: 0.78 }}
        animate={{ y: '0%', rotate: 0, scale: 1 }}
        transition={{ ...springs.bouncy, delay: 0.45 }}
      >
        <m.div className="ob-hero-ball-in" style={{ x: ballX, y: ballY, rotate: ballRot }}>
          <FacetedBall />
        </m.div>
      </m.div>
    </div>
  );
}

/* ---------- progress ---------- */

const START = 0.3;

/** A touchline that draws itself across the top, with a ball riding the front of it. */
export function ProgressTrack({ index, total }: { index: number; total: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The bar starts about a third full, so the first answer already feels like a move.
  const at = (i: number) => (total > 0 ? START + (1 - START) * (i / total) : START);
  const progress = at(index);
  const half = Math.round(total / 2);
  return (
    <div className="ob-track" ref={ref} aria-hidden="true">
      <div className="ob-track-base" />
      <m.div className="ob-track-fill" initial={false} animate={{ scaleX: progress }} transition={springs.smooth} />
      {Array.from({ length: total + 1 }, (_, i) => (
        <span
          key={i}
          className={`ob-tick${i <= index ? ' done' : ''}${i === half ? ' half' : ''}`}
          style={{ left: `${at(i) * 100}%` }}
        />
      ))}
      <m.span
        className="ob-track-ball"
        initial={false}
        animate={{ x: width * progress, rotate: progress * 720 }}
        transition={springs.smooth}
      >
        <FacetedBall />
      </m.span>
    </div>
  );
}

/* ---------- the player card, filling in ---------- */

function Slot({ value, placeholder }: { value: string; placeholder: string }) {
  const filled = Boolean(value);
  return (
    <span className={filled ? 'ob-slot on' : 'ob-slot'}>
      <m.span
        key={filled ? 'on' : 'off'}
        className="ob-slot-in"
        initial={{ y: '110%' }}
        animate={{ y: '0%' }}
        transition={springs.snappy}
      >
        {filled ? value : placeholder}
      </m.span>
    </span>
  );
}

/** The small card docked under the progress line. Each answer lands on it as it is given. */
export function LiveCard(props: {
  name: string; position: string; ageGroup: string; team: string; color: string | null; crest: string;
}) {
  const { name, position, ageGroup, team, color, crest } = props;
  return (
    <m.div
      className="ob-dock"
      aria-hidden="true"
      initial={{ clipPath: 'inset(0 0 100% 0)' }}
      animate={{ clipPath: 'inset(0 0 0% 0)' }}
      transition={springs.smooth}
    >
      {color && isCrest(crest) ? (
        <span className="ob-dock-crest art"><Crest id={crest} fill={color} /></span>
      ) : (
        <m.span
          className="ob-dock-crest"
          initial={false}
          animate={{ backgroundColor: color ?? 'rgba(238,243,234,0)' }}
          transition={springs.snappy}
        >
          {team ? team[0].toUpperCase() : ''}
        </m.span>
      )}
      <span className="ob-dock-text">
        <span className="ob-dock-name">
          <Slot value={name.trim()} placeholder="Your name" />
        </span>
        <span className="ob-dock-meta">
          <Slot value={position} placeholder="Position" />
          <i />
          <Slot value={ageGroup} placeholder="Age group" />
          <i />
          <Slot value={team} placeholder="Team" />
        </span>
      </span>
    </m.div>
  );
}

/** The finished card on the last screen: the same card, full size. */
export function PlayerCard(props: {
  name: string; position: string; ageGroup: string; age: number | null; teams: string[]; color: string; crest: string;
}) {
  const { name, position, ageGroup, age, teams, color, crest } = props;
  const row = (i: number, child: string) => (
    <span className="ob-card-mask">
      <m.span
        className="ob-card-row"
        initial={{ y: '115%' }}
        animate={{ y: '0%' }}
        transition={{ ...springs.smooth, delay: 0.25 + i * 0.09 }}
      >
        {child}
      </m.span>
    </span>
  );
  return (
    <m.div
      className="ob-card"
      style={{ ['--team' as string]: color } as CSSProperties}
      initial={{ clipPath: 'inset(100% 0 0 0)' }}
      animate={{ clipPath: 'inset(0% 0 0 0)' }}
      transition={springs.smooth}
    >
      <svg className="ob-card-lines" viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <circle cx="250" cy="40" r="70" />
        <line x1="0" y1="40" x2="300" y2="40" />
        <rect x="-10" y="120" width="120" height="90" />
      </svg>
      <div className="ob-card-top">
        <span className={isCrest(crest) ? 'ob-card-crest art' : 'ob-card-crest'} aria-hidden="true">
          {isCrest(crest) ? <Crest id={crest} fill="#07140d" ink={color} /> : (teams[0] ?? '?')[0].toUpperCase()}
        </span>
        <div className="ob-card-pos">{row(0, position)}</div>
      </div>
      <div className="ob-card-name">{row(1, name || 'Player')}</div>
      <div className="ob-card-meta">
        {row(2, `${ageGroup || 'Age group open'}${age !== null ? `  ·  ${age}` : ''}`)}
      </div>
      <div className="ob-card-foot">{row(3, teams.join(', '))}</div>
    </m.div>
  );
}

/* ---------- one pitch for "where" and "which spot" ---------- */

/** Where each position stands on the pitch: x across, y up from the keeper (300 x 440). */
export const SPOTS: Record<string, [number, number]> = {
  GK: [150, 388],
  LWB: [46, 262], LB: [58, 322], CB: [150, 322], RB: [242, 322], RWB: [254, 262],
  CDM: [150, 238], LM: [46, 188], CM: [150, 188], RM: [254, 188], CAM: [150, 138],
  LW: [58, 100], CF: [150, 100], RW: [242, 100], ST: [150, 42],
};
export const BANDS: Record<PositionGroup, { y: number; h: number }> = {
  forward: { y: 14, h: 118 },
  midfielder: { y: 132, h: 112 },
  defender: { y: 244, h: 106 },
  goalkeeper: { y: 350, h: 78 },
};
const GROUPS: PositionGroup[] = ['forward', 'midfielder', 'defender', 'goalkeeper'];
const ZOOM = 1.12;

/**
 * Both pitch questions live on this one drawing. Choosing a line of the pitch
 * moves the camera in on it and the exact spots appear; the screen itself
 * never changes, so it reads as one question getting more precise.
 */
export function PitchPicker(props: {
  step: 'zone' | 'spot';
  group: PositionGroup | null;
  position: string;
  shake: number;
  onGroup: (g: PositionGroup) => void;
  onSpot: (p: string) => void;
}) {
  const { step, group, position, shake, onGroup, onSpot } = props;
  const zoomed = step === 'spot' && group !== null;
  const band = group ? BANDS[group] : null;
  const maxShift = ((ZOOM - 1) / 2) * 100;
  const shift = band ? clamp(((220 - (band.y + band.h / 2)) / 440) * 100 * ZOOM, -maxShift, maxShift) : 0;
  const spots = useMemo(() => (group ? POSITIONS_BY_GROUP[group] : []), [group]);

  const keys = (fn: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };

  return (
    <m.div
      key={shake}
      className={`ob-pitch-wrap ${step}`}
      animate={shake ? { x: [0, -9, 9, -6, 6, 0] } : undefined}
      transition={{ duration: 0.34 }}
    >
      <m.div
        className="ob-pitch-cam"
        initial={false}
        animate={{ scale: zoomed ? ZOOM : 1, y: `${zoomed ? shift : 0}%` }}
        transition={springs.smooth}
      >
        <m.svg
          className="ob-pitch-lines"
          viewBox="0 0 300 440"
          aria-hidden="true"
          initial={{ clipPath: 'inset(100% 0 0 0)' }}
          animate={{ clipPath: 'inset(0% 0 0 0)' }}
          transition={springs.smooth}
        >
          <rect x="24" y="10" width="252" height="420" rx="12" />
          <line x1="24" y1="220" x2="276" y2="220" />
          <circle cx="150" cy="220" r="38" />
          <rect x="86" y="10" width="128" height="52" />
          <rect x="86" y="378" width="128" height="52" />
        </m.svg>

        {GROUPS.map((g) => {
          const b = BANDS[g];
          const on = g === group;
          const away = step === 'spot' && !on;
          const style = {
            top: `${(b.y / 440) * 100}%`,
            height: `${(b.h / 440) * 100}%`,
          } satisfies CSSProperties;
          if (step === 'spot') {
            return on ? <div key={g} className="ob-band ghost" style={style} aria-hidden="true" /> : (
              <div key={g} className="ob-band away" style={style} aria-hidden="true" />
            );
          }
          return (
            <button
              key={g}
              type="button"
              className={`${on ? 'ob-band on' : 'ob-band'}${away ? ' away' : ''}`}
              style={style}
              aria-pressed={on}
              onClick={() => onGroup(g)}
              onKeyDown={keys(() => onGroup(g))}
            >
              {POSITION_GROUP_LABEL[g]}
            </button>
          );
        })}

        {step === 'spot' &&
          spots.map((p, i) => {
            const [x, y] = SPOTS[p];
            const on = p === position;
            return (
              <m.button
                key={`${group}-${p}`}
                type="button"
                className={on ? 'ob-spot on' : 'ob-spot'}
                style={{ left: `${(x / 300) * 100}%`, top: `${(y / 440) * 100}%` }}
                aria-pressed={on}
                aria-label={p}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ ...springs.snappy, delay: 0.12 + i * 0.05 }}
                onClick={() => onSpot(p)}
                onKeyDown={keys(() => onSpot(p))}
              >
                {p}
              </m.button>
            );
          })}
      </m.div>
    </m.div>
  );
}

/* ---------- inputs that are not the browser's own ---------- */

export function isoFromParts(d: string, mo: string, y: string): string {
  if (d.length < 1 || mo.length < 1 || y.length !== 4) return '';
  const day = Number(d);
  const month = Number(mo);
  const year = Number(y);
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return '';
  if (year < 1940 || month < 1 || month > 12 || day < 1) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  if (date.getTime() > Date.now()) return '';
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Day, month, year as three big boxes that hand the cursor on by themselves. */
export function DateFields({
  value, onChange, bad,
}: { value: string; onChange: (iso: string, anyTyped: boolean) => void; bad?: boolean }) {
  const [yy = '', mm = '', dd = ''] = value ? value.split('-') : [];
  const [parts, setParts] = useState({ d: dd ? String(Number(dd)) : '', m: mm ? String(Number(mm)) : '', y: yy });
  const refs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];

  const set = (key: 'd' | 'm' | 'y', raw: string) => {
    const max = key === 'y' ? 4 : 2;
    const digits = raw.replace(/\D/g, '').slice(0, max);
    const next = { ...parts, [key]: digits };
    setParts(next);
    onChange(isoFromParts(next.d, next.m, next.y), Boolean(next.d || next.m || next.y));
    const i = key === 'd' ? 0 : key === 'm' ? 1 : 2;
    const full = key === 'y' ? false : digits.length === 2 || (digits.length === 1 && Number(digits) > (key === 'd' ? 3 : 1));
    if (full && i < 2) refs[i + 1].current?.focus();
  };
  const back = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && e.currentTarget.value === '' && i > 0) refs[i - 1].current?.focus();
  };

  const field = (i: number, key: 'd' | 'm' | 'y', label: string, ph: string, wide?: boolean) => (
    <label className={wide ? 'ob-date-field wide' : 'ob-date-field'}>
      <input
        ref={refs[i]}
        className={bad ? 'ob-big-input bad' : 'ob-big-input'}
        value={parts[key]}
        onChange={(e) => set(key, e.target.value)}
        onKeyDown={back(i)}
        inputMode="numeric"
        autoComplete={key === 'd' ? 'bday-day' : key === 'm' ? 'bday-month' : 'bday-year'}
        placeholder={ph}
        aria-label={label}
        maxLength={key === 'y' ? 4 : 2}
        autoFocus={i === 0}
      />
      <span>{label}</span>
    </label>
  );
  return (
    <div className="ob-date" role="group" aria-label="Date of birth">
      {field(0, 'd', 'Day', 'DD')}
      {field(1, 'm', 'Month', 'MM')}
      {field(2, 'y', 'Year', 'YYYY', true)}
    </div>
  );
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Kick-off as two scoreboard dials, hours and five-minute steps, with a switch for the
 * players whose match times change every week: switched on, there is no usual time at all.
 */
export function TimeDial({
  value, onChange, varies, onVaries,
}: { value: string; onChange: (v: string) => void; varies: boolean; onVaries: (v: boolean) => void }) {
  const [h, mi] = value.split(':').map((s) => Number(s));
  const hour = Number.isFinite(h) ? h : 10;
  const minute = Number.isFinite(mi) ? mi : 0;
  const bump = (dh: number, dm: number) => {
    const total = (((hour * 60 + minute + dh * 60 + dm * 5) % 1440) + 1440) % 1440;
    onChange(`${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`);
  };
  const arrow = (up: boolean) => (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  return (
    <>
      <div className={varies ? 'ob-clock off' : 'ob-clock'} role="group" aria-label="Usual kick-off time" aria-disabled={varies}>
        <div className="ob-clock-col">
          <button type="button" className="ob-dial-btn small" disabled={varies} onClick={() => bump(1, 0)} aria-label="Later by an hour">{arrow(true)}</button>
          <span className="ob-clock-num" aria-live="polite">{varies ? '--' : pad2(hour)}</span>
          <button type="button" className="ob-dial-btn small" disabled={varies} onClick={() => bump(-1, 0)} aria-label="Earlier by an hour">{arrow(false)}</button>
        </div>
        <span className="ob-clock-sep" aria-hidden="true">:</span>
        <div className="ob-clock-col">
          <button type="button" className="ob-dial-btn small" disabled={varies} onClick={() => bump(0, 1)} aria-label="Later by five minutes">{arrow(true)}</button>
          <span className="ob-clock-num" aria-live="polite">{varies ? '--' : pad2(minute)}</span>
          <button type="button" className="ob-dial-btn small" disabled={varies} onClick={() => bump(0, -1)} aria-label="Earlier by five minutes">{arrow(false)}</button>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={varies}
        className={varies ? 'ob-switch on' : 'ob-switch'}
        onClick={() => onVaries(!varies)}
      >
        <span className="ob-switch-track" aria-hidden="true"><span className="ob-switch-knob" /></span>
        <span className="ob-switch-text">
          <strong>No usual time</strong>
          <span>It changes every match. You set it each time.</span>
        </span>
      </button>
    </>
  );
}
