import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { m } from 'motion/react';
import { useStore } from '../store/AppStore';
import {
  AGE_GROUPS, MATCH_LENGTHS, POSITIONS_BY_GROUP, POSITION_GROUP_BLURB, POSITION_GROUP_LABEL, REMINDER_LEADS,
  TEAM_COLORS, type PositionGroup,
} from '../types';
import { currentAge, suggestAgeGroup } from '../lib/date';
import { springs } from '../lib/motion';
import { accountsAvailable } from '../lib/auth';
import { useSync } from '../store/SyncProvider';
import { BusyLabel } from './ui';
import { JoinQuestionCard } from './AccountSettings';
import { Logo } from './Logo';
import { MovedBanner } from './MovedBanner';

interface DraftTeam {
  name: string;
  color: string;
}

type StepId = 'welcome' | 'name' | 'born' | 'age' | 'zone' | 'spot' | 'team' | 'match' | 'remind' | 'review';

const GROUPS: PositionGroup[] = ['forward', 'midfielder', 'defender', 'goalkeeper'];
const AGE_CHOICES = ['', ...AGE_GROUPS];

/** Where each position stands on the pitch drawing: x across, y up from the keeper (300 x 440). */
const SPOTS: Record<string, [number, number]> = {
  GK: [150, 388],
  LWB: [34, 262], LB: [58, 322], CB: [150, 322], RB: [242, 322], RWB: [266, 262],
  CDM: [150, 232], LM: [46, 188], CM: [150, 188], RM: [254, 188], CAM: [150, 144],
  LW: [58, 96], CF: [150, 96], RW: [242, 96], ST: [150, 52],
};
const USUAL_SPOT: Record<PositionGroup, string> = { goalkeeper: 'GK', defender: 'CB', midfielder: 'CM', forward: 'ST' };
const BANDS: Record<PositionGroup, { y: number; h: number }> = {
  forward: { y: 14, h: 118 },
  midfielder: { y: 132, h: 112 },
  defender: { y: 244, h: 106 },
  goalkeeper: { y: 350, h: 78 },
};

/** A headline whose words rise out from behind a mask, one after another. */
function Rise({ children }: { children: string }) {
  return (
    <h1 className="ob-title" aria-label={children}>
      {children.split(' ').map((word, i) => (
        <span className="ob-word" key={i} aria-hidden="true">
          <m.span
            className="ob-word-in"
            initial={{ y: '112%', rotate: 5 }}
            animate={{ y: '0%', rotate: 0 }}
            transition={{ ...springs.smooth, delay: 0.06 + i * 0.05 }}
          >
            {word}
          </m.span>
        </span>
      ))}
    </h1>
  );
}

/**
 * First-run setup, before anyone has an account: ten short screens, one
 * question each, about the player, the team, and how matches usually go.
 * Everything lands on this phone first; signing in comes straight after and
 * carries it to the account. Someone who already has an account can skip
 * straight to signing in from the first screen.
 */
export function OnboardingScreen({
  onBack, onSignIn,
}: { onBack?: () => void; onSignIn?: () => void } = {}) {
  const { profile, settings, updateProfile, updateSettings, addTeam, teams } = useStore();

  const [stepIndex, setStepIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(0);

  const [name, setName] = useState(profile.name);
  const [dob, setDob] = useState(profile.dateOfBirth);
  const [ageGroup, setAgeGroup] = useState(profile.ageGroup);
  const [touchedAge, setTouchedAge] = useState(Boolean(profile.ageGroup));
  const [group, setGroup] = useState<PositionGroup | null>(profile.onboardedAt ? profile.positionGroup : null);
  const [position, setPosition] = useState(profile.onboardedAt ? profile.position : '');
  const [draftTeams, setDraftTeams] = useState<DraftTeam[]>([{ name: '', color: TEAM_COLORS[0] }]);
  const [matchLength, setMatchLength] = useState(settings.defaultMatchLength);
  const [kickoff, setKickoff] = useState(settings.defaultKickoff);
  const [lead, setLead] = useState(settings.reminderLeadMinutes);

  const age = useMemo(() => currentAge(dob), [dob]);
  const suggested = useMemo(() => suggestAgeGroup(dob), [dob]);
  const effectiveAge = touchedAge ? ageGroup : suggested || ageGroup;

  // The exact-position screen has nothing to choose for a keeper.
  const steps = useMemo<StepId[]>(() => {
    const all: StepId[] = ['welcome', 'name', 'born', 'age', 'zone', 'spot', 'team', 'match', 'remind', 'review'];
    return group === 'goalkeeper' ? all.filter((s) => s !== 'spot') : all;
  }, [group]);
  const step = steps[Math.min(stepIndex, steps.length - 1)];

  const go = (to: number) => {
    setDir(to > stepIndex ? 1 : -1);
    setStepIndex(Math.max(0, Math.min(steps.length - 1, to)));
    setError('');
  };

  const refuse = (message: string) => {
    setError(message);
    setShake((n) => n + 1);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(30);
  };

  const pickGroup = (next: PositionGroup) => {
    setGroup(next);
    if (!POSITIONS_BY_GROUP[next].includes(position)) setPosition(USUAL_SPOT[next]);
    setError('');
  };

  const finish = () => {
    const named = draftTeams.filter((t) => t.name.trim());
    if (!group || named.length === 0) return;
    for (const team of named) {
      addTeam({
        name: team.name.trim(),
        ageGroup: effectiveAge,
        position,
        color: team.color,
        notes: '',
      });
    }
    updateSettings({ defaultMatchLength: matchLength, defaultKickoff: kickoff, reminderLeadMinutes: lead });
    updateProfile({
      name: name.trim(),
      dateOfBirth: dob,
      ageGroup: effectiveAge,
      ageGroupYear: new Date().getFullYear(),
      position,
      positionGroup: group,
      onboardedAt: new Date().toISOString(),
    });
  };

  const next = () => {
    if (step === 'name' && !name.trim()) return refuse('What should we call you?');
    if (step === 'zone' && !group) return refuse('Tap the part of the pitch you play in.');
    if (step === 'team' && draftTeams.every((t) => !t.name.trim())) {
      return refuse('Name at least one team. You can add more later.');
    }
    if (step === 'review') return finish();
    go(stepIndex + 1);
  };

  const back = () => {
    if (stepIndex === 0) return onBack?.();
    go(stepIndex - 1);
  };

  // The headline takes focus on each new screen, so a screen reader starts at the top.
  const titleRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [step]);

  const enterToContinue = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
      e.preventDefault();
      next();
    }
  };

  const setTeam = (i: number, patch: Partial<DraftTeam>) =>
    setDraftTeams((list) => list.map((t, idx) => (idx === i ? { ...t, ...patch } : t)));

  const ageIndex = Math.max(0, AGE_CHOICES.indexOf(effectiveAge));
  const stepAge = (by: number) => {
    setTouchedAge(true);
    setAgeGroup(AGE_CHOICES[(ageIndex + by + AGE_CHOICES.length) % AGE_CHOICES.length]);
  };
  const lengthIndex = Math.max(0, MATCH_LENGTHS.indexOf(matchLength));
  const stepLength = (by: number) =>
    setMatchLength(MATCH_LENGTHS[Math.max(0, Math.min(MATCH_LENGTHS.length - 1, lengthIndex + by))]);

  const first = name.trim().split(/\s+/)[0] || 'there';
  const lastStep = step === 'review';
  const teamColor = draftTeams[0]?.color ?? TEAM_COLORS[0];

  return (
    <div className="onboarding ob" onKeyDown={enterToContinue}>
      <div className="ob-top">
        <div className="onboard-brand">
          <Logo />
          Matchday
        </div>
        {step !== 'welcome' && (
          <div className="ob-count" aria-label={`Step ${stepIndex} of ${steps.length - 1}`}>
            {String(stepIndex).padStart(2, '0')}<span>/{String(steps.length - 1).padStart(2, '0')}</span>
          </div>
        )}
      </div>
      <div className="ob-track" aria-hidden="true">
        <m.div
          className="ob-track-fill"
          initial={false}
          animate={{ scaleX: stepIndex / (steps.length - 1) }}
          transition={springs.smooth}
        />
      </div>

      <div className="ob-stage">
        <m.div
          key={step}
          className="ob-screen"
          initial={{ clipPath: dir > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', x: dir * 56 }}
          animate={{ clipPath: 'inset(0 0 0 0%)', x: 0 }}
          transition={springs.smooth}
        >
          <div className="ob-body" tabIndex={-1} ref={titleRef}>
            {step === 'welcome' && (
              <>
                <MovedBanner signedOut />
                <Rise>Every match. Every stat. Yours.</Rise>
                <p className="ob-lead">
                  Matchday keeps your fixtures, results and stats in one place, and it works with no signal. A few
                  quick questions, then your player card is ready.
                </p>
                <SignedInAs />
                <div className="ob-welcome-ball" aria-hidden="true">
                  <Logo />
                </div>
              </>
            )}

            {step === 'name' && (
              <>
                <Rise>What should we call you?</Rise>
                <p className="ob-lead">A first name is plenty. It goes on your player card.</p>
                <m.input
                  key={shake}
                  className="ob-big-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="given-name"
                  autoFocus
                  aria-label="Your name"
                  animate={shake ? { x: [0, -9, 9, -6, 6, 0] } : undefined}
                  transition={{ duration: 0.34 }}
                />
              </>
            )}

            {step === 'born' && (
              <>
                <Rise>{`When's your birthday, ${first}?`}</Rise>
                <p className="ob-lead">
                  It suggests your age group, and the app asks again when a new season starts. You can skip it.
                </p>
                <input
                  className="ob-big-input date"
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  aria-label="Date of birth"
                />
                <div className="ob-readout" aria-live="polite">
                  {age !== null ? (
                    <>
                      <span className="ob-readout-num">{age}</span>
                      <span className="ob-readout-unit">years old</span>
                    </>
                  ) : (
                    <span className="ob-readout-unit">Rather not say? Just continue.</span>
                  )}
                </div>
              </>
            )}

            {step === 'age' && (
              <>
                <Rise>Which age group do you play in?</Rise>
                <p className="ob-lead">
                  {suggested && !touchedAge
                    ? `From your birthday, ${suggested} looks right. Change it if you play up or down.`
                    : 'Use the arrows. Not sure yet is fine.'}
                </p>
                <div className="ob-dial">
                  <button type="button" className="ob-dial-btn" onClick={() => stepAge(-1)} aria-label="Younger">
                    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                      <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <m.div
                    key={effectiveAge || 'none'}
                    className="ob-dial-value"
                    initial={{ y: 28 * dir, clipPath: 'inset(0 0 100% 0)' }}
                    animate={{ y: 0, clipPath: 'inset(0 0 0% 0)' }}
                    transition={springs.snappy}
                    aria-live="polite"
                  >
                    {effectiveAge || '?'}
                  </m.div>
                  <button type="button" className="ob-dial-btn" onClick={() => stepAge(1)} aria-label="Older">
                    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                      <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
                <p className="ob-dial-caption">{effectiveAge || 'Not sure yet'}</p>
              </>
            )}

            {step === 'zone' && (
              <>
                <Rise>Where on the pitch are you at home?</Rise>
                <p className="ob-lead">
                  Tap your part of the pitch. It decides which stats Matchday tracks: a keeper gets saves and clean
                  sheets, not shots and conversion.
                </p>
                <m.div key={shake} animate={shake ? { x: [0, -9, 9, -6, 6, 0] } : undefined} transition={{ duration: 0.34 }}>
                  <svg className="ob-pitch" viewBox="0 0 300 440" role="group" aria-label="Pitch">
                    <PitchLines />
                    {GROUPS.map((g) => {
                      const band = BANDS[g];
                      const on = g === group;
                      return (
                        <g
                          key={g}
                          className={on ? 'ob-band on' : 'ob-band'}
                          role="button"
                          tabIndex={0}
                          aria-pressed={on}
                          aria-label={`${POSITION_GROUP_LABEL[g]}: ${POSITION_GROUP_BLURB[g]}`}
                          onClick={() => pickGroup(g)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              pickGroup(g);
                            }
                          }}
                        >
                          <rect x="6" y={band.y} width="288" height={band.h} rx="10" />
                          <text x="150" y={band.y + band.h / 2 + 7} textAnchor="middle">
                            {POSITION_GROUP_LABEL[g].toUpperCase()}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </m.div>
                <p className="ob-picked" aria-live="polite">
                  {group ? POSITION_GROUP_BLURB[group] : ' '}
                </p>
              </>
            )}

            {step === 'spot' && group && (
              <>
                <Rise>Which spot exactly?</Rise>
                <p className="ob-lead">Your usual position as a {POSITION_GROUP_LABEL[group].toLowerCase()}. It can change later in Setup.</p>
                <svg className="ob-pitch tall" viewBox="0 0 300 440" role="group" aria-label="Positions">
                  <PitchLines />
                  <rect className="ob-band-ghost" x="6" y={BANDS[group].y} width="288" height={BANDS[group].h} rx="10" />
                  {POSITIONS_BY_GROUP[group].map((p) => {
                    const [x, y] = SPOTS[p];
                    const on = p === position;
                    return (
                      <g
                        key={p}
                        className={on ? 'ob-spot on' : 'ob-spot'}
                        role="button"
                        tabIndex={0}
                        aria-pressed={on}
                        aria-label={p}
                        onClick={() => setPosition(p)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPosition(p);
                          }
                        }}
                      >
                        <circle cx={x} cy={y} r="21" />
                        <text x={x} y={y + 5} textAnchor="middle">{p}</text>
                      </g>
                    );
                  })}
                </svg>
              </>
            )}

            {step === 'team' && (
              <>
                <Rise>Who do you play for?</Rise>
                <p className="ob-lead">Each team gets its own colour on the calendar. Add every team you turn out for.</p>
                <div className="ob-team-hero">
                  <m.div
                    className="ob-crest"
                    animate={{ backgroundColor: teamColor }}
                    transition={springs.snappy}
                    aria-hidden="true"
                  >
                    {(draftTeams[0]?.name.trim()[0] ?? '?').toUpperCase()}
                  </m.div>
                  <m.input
                    key={shake}
                    className="ob-big-input"
                    value={draftTeams[0]?.name ?? ''}
                    onChange={(e) => setTeam(0, { name: e.target.value })}
                    placeholder="Team name"
                    aria-label="Team name"
                    autoFocus
                    animate={shake ? { x: [0, -9, 9, -6, 6, 0] } : undefined}
                    transition={{ duration: 0.34 }}
                  />
                </div>
                <Swatches value={teamColor} onPick={(c) => setTeam(0, { color: c })} />

                {draftTeams.slice(1).map((team, i) => (
                  <m.div
                    key={i}
                    className="ob-extra-team"
                    initial={{ clipPath: 'inset(0 0 100% 0)' }}
                    animate={{ clipPath: 'inset(0 0 0% 0)' }}
                    transition={springs.smooth}
                  >
                    <span className="ob-extra-dot" style={{ background: team.color }} />
                    <input
                      className="ob-small-input"
                      value={team.name}
                      onChange={(e) => setTeam(i + 1, { name: e.target.value })}
                      placeholder="Another team"
                      aria-label={`Team ${i + 2} name`}
                    />
                    <Swatches small value={team.color} onPick={(c) => setTeam(i + 1, { color: c })} />
                    <button
                      type="button"
                      className="ob-remove"
                      onClick={() => setDraftTeams((l) => l.filter((_, idx) => idx !== i + 1))}
                      aria-label={`Remove team ${i + 2}`}
                    >
                      Remove
                    </button>
                  </m.div>
                ))}
                {draftTeams.length < 6 && (
                  <button
                    type="button"
                    className="link-btn ob-add"
                    onClick={() =>
                      setDraftTeams((l) => [...l, { name: '', color: TEAM_COLORS[l.length % TEAM_COLORS.length] }])
                    }
                  >
                    Add another team
                  </button>
                )}
                {teams.length > 0 && <p className="muted small">{teams.length} team(s) already saved on this phone.</p>}
              </>
            )}

            {step === 'match' && (
              <>
                <Rise>How does a match day usually go?</Rise>
                <p className="ob-lead">These fill in for you each time you add a game. Change any single game when you need to.</p>
                <div className="ob-pair">
                  <div className="ob-pair-col">
                    <span className="ob-pair-label">Match length</span>
                    <div className="ob-mini-dial">
                      <button type="button" className="ob-dial-btn small" onClick={() => stepLength(-1)} aria-label="Shorter">
                        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /></svg>
                      </button>
                      <div className="ob-mini-value" aria-live="polite">
                        {matchLength}
                        <span>min</span>
                      </div>
                      <button type="button" className="ob-dial-btn small" onClick={() => stepLength(1)} aria-label="Longer">
                        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h14M12 5v14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /></svg>
                      </button>
                    </div>
                  </div>
                  <div className="ob-pair-col">
                    <span className="ob-pair-label">Usual kick-off</span>
                    <input
                      className="ob-time"
                      type="time"
                      value={kickoff}
                      onChange={(e) => setKickoff(e.target.value)}
                      aria-label="Usual kick-off time"
                    />
                  </div>
                </div>
              </>
            )}

            {step === 'remind' && (
              <>
                <Rise>When should we nudge you?</Rise>
                <p className="ob-lead">A reminder before every kick-off you add. Pick how early.</p>
                <div className="ob-ladder" role="radiogroup" aria-label="Reminder">
                  {REMINDER_LEADS.map((r) => {
                    const on = r.value === lead;
                    return (
                      <button
                        key={r.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className={on ? 'ob-rung on' : 'ob-rung'}
                        onClick={() => setLead(r.value)}
                      >
                        <span className="ob-rung-text">{r.label}</span>
                        <m.span
                          className="ob-rung-bar"
                          initial={false}
                          animate={{ scaleX: on ? 1 : 0 }}
                          transition={springs.snappy}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {step === 'review' && group && (
              <>
                <Rise>{`That's you, ${first}.`}</Rise>
                <p className="ob-lead">
                  {accountsAvailable()
                    ? 'One more step after this: sign in with your email so it is saved to an account and follows you to any phone.'
                    : 'Everything stays on this phone. Nothing is uploaded.'}
                </p>
                <div className="ob-card" style={{ ['--team' as string]: teamColor }}>
                  <div className="ob-card-pos">{position || POSITION_GROUP_LABEL[group]}</div>
                  <div className="ob-card-name">{name.trim() || 'Player'}</div>
                  <div className="ob-card-meta">
                    {effectiveAge || 'Age group open'}
                    {age !== null ? ` · ${age}` : ''}
                  </div>
                  <div className="ob-card-foot">
                    <span className="ob-card-dot" />
                    {draftTeams.filter((t) => t.name.trim()).map((t) => t.name.trim()).join(', ')}
                  </div>
                </div>
                <dl className="ob-facts">
                  <div><dt>Matches</dt><dd>{matchLength} min, kick-off {kickoff}</dd></div>
                  <div><dt>Reminder</dt><dd>{REMINDER_LEADS.find((r) => r.value === lead)?.label ?? `${lead} min before`}</dd></div>
                </dl>
              </>
            )}

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </div>
        </m.div>
      </div>

      <div className="ob-foot">
        {step !== 'welcome' || onBack ? (
          <button type="button" className="ghost-btn wide" onClick={back}>
            Back
          </button>
        ) : (
          <span className="wide" />
        )}
        <button type="button" className="primary-btn wide" onClick={next}>
          {step === 'welcome' ? 'Get started' : lastStep ? (accountsAvailable() ? 'Looks right' : "Let's go") : 'Continue'}
        </button>
      </div>
      {step === 'welcome' && onSignIn && (
        <button type="button" className="link-btn ob-have" onClick={onSignIn}>
          I already have an account
        </button>
      )}
    </div>
  );
}

function PitchLines() {
  return (
    <g className="ob-lines" aria-hidden="true">
      <rect x="6" y="6" width="288" height="428" rx="14" />
      <line x1="6" y1="220" x2="294" y2="220" />
      <circle cx="150" cy="220" r="38" />
      <rect x="82" y="6" width="136" height="54" />
      <rect x="82" y="380" width="136" height="54" />
    </g>
  );
}

function Swatches({ value, onPick, small }: { value: string; onPick: (c: string) => void; small?: boolean }) {
  return (
    <div className={small ? 'ob-swatches small' : 'ob-swatches'} role="radiogroup" aria-label="Team colour">
      {TEAM_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={`Colour ${c}`}
          className={c === value ? 'ob-swatch on' : 'ob-swatch'}
          style={{ background: c }}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  );
}

/**
 * Signed in already, with no player on the account yet: who this is being set
 * up for, and the way out for someone who meant to join a family that already
 * uses Matchday (be invited, then check again).
 */
function SignedInAs() {
  const sync = useSync();
  if (!sync.available || !sync.account) return null;
  const email = sync.account.email;
  const searching = sync.status === 'checking' || sync.status === 'syncing';

  if (sync.joinQuestion) return <JoinQuestionCard sync={sync} />;
  return (
    <div className="detail-block">
      <p className="small">
        Signed in as <strong>{email}</strong>
        {sync.household ? `, in ${sync.household.name}.` : '. There is no player on this account yet.'}
      </p>
      {!sync.household && (
        <p className="muted small">
          Joining a family that already uses Matchday? Ask them to invite this email from{' '}
          <strong>Setup, Sharing with your family</strong>, then check again.
        </p>
      )}
      <div className="button-row">
        <button className="link-btn" disabled={searching} onClick={() => sync.syncNow()}>
          <BusyLabel busy={searching} text="Checking…">
            Check again
          </BusyLabel>
        </button>
        <button className="link-btn" disabled={searching} onClick={() => void sync.signOut()}>
          Use a different email
        </button>
      </div>
    </div>
  );
}
