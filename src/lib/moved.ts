/**
 * Where Matchday has moved to, when it has. Set the MOVED_TO repository
 * variable (see README, "Hosting it") to the new address and rebuild the old
 * site: its copies then say so. Returns null on the new site itself, and when
 * nothing is set or the value isn't a usable https address.
 */
export function movedTarget(setting: string | undefined, currentOrigin: string): string | null {
  const raw = (setting ?? '').trim();
  if (!raw) return null;
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }
  if (target.protocol !== 'https:') return null;
  if (target.origin === currentOrigin) return null;
  return target.href;
}
