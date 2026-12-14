import { useState } from 'react';
import { movedTarget } from '../lib/moved';

const SEEN = 'matchday.movedBannerHidden';

/**
 * Shown on the old address after Matchday moves: a link to the new one, and
 * what to do first. It shows on the sign-in screen and the academy side too,
 * so nobody who opens the old link misses it; signedOut gives the short
 * version for a phone with nothing on it yet. Closing it hides it until the next visit, because the
 * old site goes away and nobody should miss it.
 */
export function MovedBanner({ signedOut = false }: { signedOut?: boolean }) {
  const target = movedTarget(import.meta.env.VITE_MOVED_TO, window.location.origin);
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(SEEN) === '1';
    } catch {
      return false;
    }
  });
  if (!target || hidden) return null;

  const hide = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(SEEN, '1');
    } catch {
      /* private mode: it just returns next time */
    }
  };

  return (
    <div className="install-banner" role="status">
      <div className="install-row">
        <span className="install-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <div className="install-text">
          <strong>Matchday has moved</strong>
          <span>
            {signedOut
              ? 'This address is closing. Open the new one and sign in there with the same email: your player, teams and matches come with you.'
              : "This address is closing. Sign in here once first, so nothing is left only on this phone, then sign in at the new one. Photos and clips don't move: open each one and tap Save to phone."}
          </span>
        </div>
        <button className="icon-btn" onClick={hide} aria-label="Hide for now">
          ✕
        </button>
      </div>
      <a className="primary-btn small" href={target} style={{ textDecoration: 'none', textAlign: 'center' }}>
        Open the new Matchday
      </a>
    </div>
  );
}
