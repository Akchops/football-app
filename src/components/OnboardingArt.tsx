import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { m, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { POSITIONS_BY_GROUP, POSITION_GROUP_LABEL, type PositionGroup } from '../types';
import { springs } from '../lib/motion';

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
const ring = (cx: number, cy: number, r: number, rotDeg: number) =>
  Array.from({ length: 5 }, (_, k) => {
    const a = ((rotDeg + 72 * k) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  });
const pts = (list: ReadonlyArray<readonly [number, number]>) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** Five-and-one panel layout of a real ball, drawn flat: chalk panels, night seams. */
const BALL = (() => {
  const centre = ring(BALL_C, BALL_C, 34, -90);
  const outer = Array.from({ length: 5 }, (_, k) => {
    const a = -90 + 72 * k;
    const rad = (a * Math.PI) / 180;
    const cx = BALL_C + 100 * Math.cos(rad);
    const cy = BALL_C + 100 * Math.sin(rad);
    return ring(cx, cy, 30, a + 180);
  });
  const seams: string[] = [];
  outer.forEach((pent, k) => {
    // from each corner of the middle patch out to the nearest corner of the patch beyond it
    seams.push(`M${centre[k][0].toFixed(1)} ${centre[k][1].toFixed(1)} L${pent[0][0].toFixed(1)} ${pent[0][1].toFixed(1)}`);
    // and from the sides of each outer patch across to its neighbour
    const next = outer[(k + 1) % 5];
    seams.push(`M${pent[1][0].toFixed(1)} ${pent[1][1].toFixed(1)} L${next[4][0].toFixed(1)} ${next[4][1].toFixed(1)}`);
  });
  return { centre, outer, seams: seams.join(' ') };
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
          <circle cx="98" cy="96" r="104" fill="#000" />
        </mask>
      </defs>
      <circle cx={BALL_C} cy={BALL_C} r={BALL_R} fill="#eef3ea" />
      <g clipPath={`url(#${clip})`}>
        <polygon points={pts(BALL.centre)} fill="#07140d" stroke="#07140d" strokeWidth="4" strokeLinejoin="round" />
        {BALL.outer.map((p, i) => (
          <polygon key={i} points={pts(p)} fill="#07140d" stroke="#07140d" strokeWidth="4" strokeLinejoin="round" />
        ))}
        <path d={BALL.seams} fill="none" stroke="#07140d" strokeWidth="3.4" strokeLinecap="round" />
        <circle cx={BALL_C} cy={BALL_C} r={BALL_R} fill="rgba(7,20,13,0.2)" mask={`url(#${shade})`} />
      </g>
      <circle cx={BALL_C} cy={BALL_C} r={BALL_R - 1.5} fill="none" stroke="#07140d" strokeWidth="3" />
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
  const progress = total > 0 ? index / total : 0;
  const half = Math.round(total / 2);
  return (
    <div className="ob-track" ref={ref} aria-hidden="true">
      <div className="ob-track-base" />
      <m.div className="ob-track-fill" initial={false} animate={{ scaleX: progress }} transition={springs.smooth} />
      {Array.from({ length: total + 1 }, (_, i) => (
        <span
          key={i}
          className={`ob-tick${i <= index ? ' done' : ''}${i === half ? ' half' : ''}`}
          style={{ left: `${(i / total) * 100}%` }}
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
export function LiveCard(props: { name: string; position: string; ageGroup: string; team: string; color: string | null }) {
  const { name, position, ageGroup, team, color } = props;
  return (
    <m.div
      className="ob-dock"
      aria-hidden="true"
      initial={{ clipPath: 'inset(0 0 100% 0)' }}
      animate={{ clipPath: 'inset(0 0 0% 0)' }}
      transition={springs.smooth}
    >
      <m.span
        className="ob-dock-crest"
        initial={false}
        animate={{ backgroundColor: color ?? 'rgba(238,243,234,0)' }}
        transition={springs.snappy}
      >
        {team ? team[0].toUpperCase() : ''}
      </m.span>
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
  name: string; position: string; ageGroup: string; age: number | null; teams: string[]; color: string;
}) {
  const { name, position, ageGroup, age, teams, color } = props;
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
        <span className="ob-card-crest" aria-hidden="true">{(teams[0] ?? '?')[0].toUpperCase()}</span>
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
      className="ob-pitch-wrap"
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

/** Kick-off as two scoreboard dials, hours and five-minute steps. */
export function TimeDial({ value, onChange }: { value: string; onChange: (v: string) => void }) {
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
    <div className="ob-clock" role="group" aria-label="Usual kick-off time">
      <div className="ob-clock-col">
        <button type="button" className="ob-dial-btn small" onClick={() => bump(1, 0)} aria-label="Later by an hour">{arrow(true)}</button>
        <span className="ob-clock-num" aria-live="polite">{pad2(hour)}</span>
        <button type="button" className="ob-dial-btn small" onClick={() => bump(-1, 0)} aria-label="Earlier by an hour">{arrow(false)}</button>
      </div>
      <span className="ob-clock-sep" aria-hidden="true">:</span>
      <div className="ob-clock-col">
        <button type="button" className="ob-dial-btn small" onClick={() => bump(0, 1)} aria-label="Later by five minutes">{arrow(true)}</button>
        <span className="ob-clock-num" aria-live="polite">{pad2(minute)}</span>
        <button type="button" className="ob-dial-btn small" onClick={() => bump(0, -1)} aria-label="Earlier by five minutes">{arrow(false)}</button>
      </div>
    </div>
  );
}
