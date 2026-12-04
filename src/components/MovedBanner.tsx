import { useState } from 'react';
import { movedTarget } from '../lib/moved';

const SEEN = 'matchday.movedBannerHidden';

/**
 * Shown on the old address after Matchday moves: a link to the new one, and
 * what to do first. Closing it hides it until the next visit, because the
 * old site goes away and nobody should miss it.
 */
export function MovedBanner() {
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
          ➡️
        </span>
        <div className="install-text">
          <strong>Matchday has moved</strong>
          <span>
            This address is closing. Sign in here once first, so nothing is left only on this phone, then sign in at the
            new one. Photos and clips don't move: open each one and tap Save to phone.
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
