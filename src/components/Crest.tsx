import { useId } from 'react';

/**
 * Team crests, drawn here and nowhere else: four outlines (shield, round, hex, kite)
 * each with four patterns (bars, band, sash, chevron). A team's crest is just one of
 * these ids; leaving it empty keeps the plain lettered square. Anything that is not
 * one of the ids below draws nothing, so a stored value can never put odd content on screen.
 */

const SHAPES = {
  shield: 'M12 8 H88 V52 C88 78 66 90 50 96 C34 90 12 78 12 52 Z',
  round: 'M50 5 A45 45 0 1 1 49.99 5 Z',
  hex: 'M50 4 L90 27 V73 L50 96 L10 73 V27 Z',
  kite: 'M50 3 L93 40 L50 97 L7 40 Z',
} as const;

const PATTERNS = {
  bars: (
    <>
      <rect x="29" y="0" width="12" height="100" />
      <rect x="59" y="0" width="12" height="100" />
    </>
  ),
  band: <rect x="0" y="39" width="100" height="22" />,
  sash: <rect x="-20" y="41" width="140" height="18" transform="rotate(-45 50 50)" />,
  chevron: <path d="M0 34 L50 64 L100 34 V54 L50 84 L0 54 Z" />,
} as const;

type Shape = keyof typeof SHAPES;
type Pattern = keyof typeof PATTERNS;

const SHAPE_NAMES: Shape[] = ['shield', 'round', 'hex', 'kite'];
const PATTERN_NAMES: Pattern[] = ['bars', 'band', 'sash', 'chevron'];

export const CREST_IDS: string[] = SHAPE_NAMES.flatMap((s) => PATTERN_NAMES.map((p) => `${s}-${p}`));

const LABEL: Record<Shape, string> = { shield: 'Shield', round: 'Round', hex: 'Hex', kite: 'Kite' };

function parse(id: string | undefined | null): { shape: Shape; pattern: Pattern } | null {
  if (!id || !CREST_IDS.includes(id)) return null;
  const [shape, pattern] = id.split('-') as [Shape, Pattern];
  return { shape, pattern };
}

export function isCrest(id: string | undefined | null): boolean {
  return parse(id) !== null;
}

export function crestLabel(id: string): string {
  const p = parse(id);
  return p ? `${LABEL[p.shape]}, ${p.pattern}` : 'No crest';
}

/** One crest, filled with the team's colour; the pattern is drawn in `ink`. */
export function Crest({
  id, fill, ink = '#07140d', className,
}: { id: string | undefined | null; fill: string; ink?: string; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const parsed = parse(id);
  if (!parsed) return null;
  const d = SHAPES[parsed.shape];
  const clip = `crest-${uid}`;
  return (
    <svg className={className ?? 'crest'} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clip}><path d={d} /></clipPath>
      </defs>
      <path d={d} fill={fill} />
      <g clipPath={`url(#${clip})`} fill={ink}>{PATTERNS[parsed.pattern]}</g>
      <path d={d} fill="none" stroke={ink} strokeWidth="4.5" strokeLinejoin="round" />
      <g transform="translate(50 50) scale(0.8) translate(-50 -50)">
        <path d={d} fill="none" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" opacity="0.55" />
      </g>
    </svg>
  );
}

/**
 * The row to choose one from: a lettered square first (no crest), then every crest in the
 * team's colour. Works on the setup screens and in the app, so it only uses the page's own colours.
 */
export function CrestPicker({
  value, onPick, color, letter, label = 'Crest',
}: { value: string; onPick: (id: string) => void; color: string; letter: string; label?: string }) {
  return (
    <div className="crest-strip" role="radiogroup" aria-label={label}>
      <button
        type="button"
        role="radio"
        aria-checked={!isCrest(value)}
        aria-label="No crest, just the first letter"
        className={!isCrest(value) ? 'crest-tile on' : 'crest-tile'}
        onClick={() => onPick('')}
      >
        <span className="crest-letter" style={{ background: color }}>{(letter || '?').toUpperCase()}</span>
      </button>
      {CREST_IDS.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={id === value}
          aria-label={crestLabel(id)}
          className={id === value ? 'crest-tile on' : 'crest-tile'}
          onClick={() => onPick(id)}
        >
          <Crest id={id} fill={color} />
        </button>
      ))}
    </div>
  );
}
