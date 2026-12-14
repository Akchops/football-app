import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { m, useReducedMotion } from 'motion/react';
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
import { Crest, CrestPicker, isCrest } from './Crest';
import { MovedBanner } from './MovedBanner';
import {
  DateFields, HeroArt, LiveCard, PitchPicker, PlayerCard, ProgressTrack, Rise, TimeDial, useNightShell,
} from './OnboardingArt';

interface DraftTeam {
  name: string;
  color: string;
  crest: string;
}

type StepId = 'welcome' | 'name' | 'born' | 'age' | 'zone' | 'spot' | 'team' | 'match' | 'remind' | 'review';

const AGE_CHOICES = ['', ...AGE_GROUPS];
const USUAL_SPOT: Record<PositionGroup, string> = { goalkeeper: 'GK', defender: 'CB', midfielder: 'CM', forward: 'ST' };
const SHAKE = { x: [0, -9, 9, -6, 6, 0] };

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
  useNightShell();
  const reduced = useReducedMotion();
  const { profile, settings, updateProfile, updateSettings, addTeam, teams } = useStore();

  const [stepIndex, setStepIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(0);

  const [name, setName] = useState(profile.name);
  const [dob, setDob] = useState(profile.dateOfBirth);
  const [dobTyped, setDobTyped] = useState(Boolean(profile.dateOfBirth));
  const [ageGroup, setAgeGroup] = useState(profile.ageGroup);
  const [touchedAge, setTouchedAge] = useState(Boolean(profile.ageGroup));
  const [group, setGroup] = useState<PositionGroup | null>(profile.onboardedAt ? profile.positionGroup : null);
  const [position, setPosition] = useState(profile.onboardedAt ? profile.position : '');
  const [draftTeams, setDraftTeams] = useState<DraftTeam[]>([{ name: '', color: TEAM_COLORS[0], crest: '' }]);
  const [matchLength, setMatchLength] = useState(settings.defaultMatchLength);
  const [kickoff, setKickoff] = useState(settings.defaultKickoff || '16:30');
  const [kickoffVaries, setKickoffVaries] = useState(settings.defaultKickoff === '');
  const [lead, setLead] = useState(settings.reminderLeadMinutes);

  const age = useMemo(() => currentAge(dob), [dob]);
  const suggested = useMemo(() => suggestAgeGroup(dob), [dob]);
  const effectiveAge = touchedAge ? ageGroup : suggested || ageGroup;

  // Every player sees the same ten screens; a keeper's exact-spot screen just has the one spot, already chosen.
  const steps: StepId[] = ['welcome', 'name', 'born', 'age', 'zone', 'spot', 'team', 'match', 'remind', 'review'];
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
        ...(isCrest(team.crest) ? { crest: team.crest } : {}),
        notes: '',
      });
    }
    updateSettings({ defaultMatchLength: matchLength, defaultKickoff: kickoffVaries ? '' : kickoff, reminderLeadMinutes: lead });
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
    if (step === 'born' && dobTyped && !dob) {
      return refuse('That date does not look right. Day, month, then a four-digit year, or clear the boxes to skip.');
    }
    if (step === 'zone' && !group) return refuse('Tap the line of the pitch you play in.');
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
  const namedTeams = draftTeams.filter((t) => t.name.trim()).map((t) => t.name.trim());
  const pitchStep = step === 'zone' || step === 'spot';
  const showDock = step !== 'welcome' && step !== 'review';
  // The zone and spot questions share one screen, so the pitch carries over between them.
  const screenKey = step === 'spot' ? 'zone' : step;

  return (
    <div className="onboarding ob ob-night" onKeyDown={enterToContinue}>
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
      <ProgressTrack index={stepIndex} total={steps.length - 1} />

      {showDock && (
        <LiveCard
          name={name}
          position={group ? position || '' : ''}
          ageGroup={effectiveAge}
          team={namedTeams[0] ?? ''}
          color={namedTeams.length > 0 ? teamColor : null}
          crest={draftTeams[0]?.crest ?? ''}
        />
      )}

      <div className="ob-stage">
        <m.div
          key={screenKey}
          className="ob-screen"
          initial={reduced ? false : { clipPath: dir > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', x: dir * 56 }}
          animate={{ clipPath: 'inset(0 0 0 0%)', x: 0 }}
          transition={springs.smooth}
        >
          <div className="ob-body" tabIndex={-1} ref={titleRef}>
            {step === 'welcome' && (
              <>
                <MovedBanner signedOut />
                <Rise big>{'Every match.|Every stat.|Yours.'}</Rise>
                <p className="ob-lead">
                  Fixtures, results and your own numbers, kept on your phone. It works with no signal. Nine questions,
                  then your player card.
                </p>
                <SignedInAs />
                <HeroArt />
              </>
            )}

            {step === 'name' && (
              <>
                <Rise>What should we call you?</Rise>
                <p className="ob-lead">A first name is enough. It goes on your player card.</p>
                <m.input
                  key={shake}
                  className={error ? 'ob-big-input bad' : 'ob-big-input'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="given-name"
                  autoFocus
                  aria-label="Your name"
                  animate={shake ? SHAKE : undefined}
                  transition={{ duration: 0.34 }}
                />
              </>
            )}

            {step === 'born' && (
              <>
                <Rise>{`When were you born, ${first}?`}</Rise>
                <p className="ob-lead">
                  It suggests your age group, and Matchday asks again when a new season starts. Leave it empty to skip.
                </p>
                <m.div
                  key={shake}
                  animate={shake ? SHAKE : undefined}
                  transition={{ duration: 0.34 }}
                >
                  <DateFields
                    value={dob}
                    bad={Boolean(error)}
                    onChange={(iso, typed) => {
                      setDob(iso);
                      setDobTyped(typed);
                      setError('');
                    }}
                  />
                </m.div>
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
                <Rise>Which age group?</Rise>
                <p className="ob-lead">
                  {suggested && !touchedAge
                    ? `From your birthday, ${suggested} looks right. Change it if you play up or down.`
                    : 'Use the arrows. Playing up or down a year? Set the group you turn out for.'}
                </p>
                <div className="ob-dial">
                  <button type="button" className="ob-dial-btn" onClick={() => stepAge(-1)} aria-label="Younger">
                    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                      <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <div className="ob-dial-window">
                    <m.div
                      key={effectiveAge || 'none'}
                      className="ob-dial-value"
                      initial={{ y: `${105 * dir}%` }}
                      animate={{ y: '0%' }}
                      transition={springs.snappy}
                      aria-live="polite"
                    >
                      {effectiveAge || '?'}
                    </m.div>
                  </div>
                  <button type="button" className="ob-dial-btn" onClick={() => stepAge(1)} aria-label="Older">
                    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                      <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
                {!effectiveAge && <p className="ob-dial-caption">Not sure yet</p>}
              </>
            )}

            {pitchStep && (
              <>
                <Rise key={step}>{step === 'zone' ? 'Where do you play?' : 'Which spot exactly?'}</Rise>
                <p className="ob-lead">
                  {step === 'zone'
                    ? 'Tap your line. It sets which stats Matchday tracks: keepers get saves and clean sheets.'
                    : group === 'goalkeeper'
                      ? 'A keeper has one spot, and it is already picked. Nothing to choose here.'
                      : group
                        ? `Your usual spot as a ${POSITION_GROUP_LABEL[group].toLowerCase()}. Change it later in Setup.`
                        : ''}
                </p>
                <PitchPicker
                  step={step === 'spot' && group ? 'spot' : 'zone'}
                  group={group}
                  position={position}
                  shake={shake}
                  onGroup={pickGroup}
                  onSpot={setPosition}
                />
                <p className="ob-picked" aria-live="polite">
                  {step === 'zone' && group ? POSITION_GROUP_BLURB[group] : ' '}
                </p>
              </>
            )}

            {step === 'team' && (
              <>
                <Rise>Who do you play for?</Rise>
                <p className="ob-lead">Name the team, pick its colour and, if you like, a crest. Each team shows in its own colour on the calendar.</p>
                <div className="ob-team-hero">
                  {isCrest(draftTeams[0]?.crest) ? (
                    <span className="ob-crest art" aria-hidden="true">
                      <Crest id={draftTeams[0].crest} fill={teamColor} />
                    </span>
                  ) : (
                    <m.div
                      className="ob-crest"
                      animate={{ backgroundColor: teamColor }}
                      transition={springs.snappy}
                      aria-hidden="true"
                    >
                      {(draftTeams[0]?.name.trim()[0] ?? '?').toUpperCase()}
                    </m.div>
                  )}
                  <m.input
                    key={shake}
                    className={error ? 'ob-big-input bad' : 'ob-big-input'}
                    value={draftTeams[0]?.name ?? ''}
                    onChange={(e) => setTeam(0, { name: e.target.value })}
                    placeholder="Team name"
                    aria-label="Team name"
                    autoFocus
                    animate={shake ? SHAKE : undefined}
                    transition={{ duration: 0.34 }}
                  />
                </div>
                <Swatches value={teamColor} onPick={(c) => setTeam(0, { color: c })} />
                <div className="ob-crest-pick">
                  <span className="ob-pair-label">Crest</span>
                  <CrestPicker
                    value={draftTeams[0]?.crest ?? ''}
                    color={teamColor}
                    letter={draftTeams[0]?.name.trim()[0] ?? '?'}
                    onPick={(id) => setTeam(0, { crest: id })}
                  />
                </div>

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
                    <button
                      type="button"
                      className="ob-remove"
                      onClick={() => setDraftTeams((l) => l.filter((_, idx) => idx !== i + 1))}
                      aria-label={`Remove team ${i + 2}`}
                    >
                      Remove
                    </button>
                    <Swatches small value={team.color} onPick={(c) => setTeam(i + 1, { color: c })} />
                  </m.div>
                ))}
                {draftTeams.length < 6 && (
                  <button
                    type="button"
                    className="link-btn ob-add"
                    onClick={() =>
                      setDraftTeams((l) => [...l, { name: '', color: TEAM_COLORS[l.length % TEAM_COLORS.length], crest: '' }])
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
                <p className="ob-lead">These fill in each time you add a fixture. Change any single game when it differs.</p>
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
                    <TimeDial value={kickoff} onChange={setKickoff} varies={kickoffVaries} onVaries={setKickoffVaries} />
                  </div>
                </div>
              </>
            )}

            {step === 'remind' && (
              <>
                <Rise>How early should we remind you?</Rise>
                <p className="ob-lead">One reminder before every kick-off you add. Pick how long before.</p>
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
                    ? 'One more step: sign in with your email so your card is saved to an account and follows you to any phone.'
                    : 'Everything stays on this phone. Nothing is uploaded.'}
                </p>
                <PlayerCard
                  name={name.trim()}
                  position={position || POSITION_GROUP_LABEL[group]}
                  ageGroup={effectiveAge}
                  age={age}
                  teams={namedTeams}
                  color={teamColor}
                  crest={draftTeams[0]?.crest ?? ''}
                />
                <dl className="ob-facts">
                  <div><dt>Matches</dt><dd>{matchLength} min, {kickoffVaries ? 'kick-off varies' : `kick-off ${kickoff}`}</dd></div>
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
          {step === 'welcome' ? 'Build my card' : lastStep ? (accountsAvailable() ? 'Save my card' : "Let's go") : 'Continue'}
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
