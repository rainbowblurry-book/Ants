/**
 * Where "Send feedback" in Settings leads (OVR-049): the owner's public game page, where players
 * comment. Empty = no page yet, and the button does not show. `VITE_FEEDBACK_URL` at build time
 * wins, so a bundle for another site can point at its own page.
 */
const PAGE = 'https://rainbowblurry.itch.io/ants';

/** The link, or null unless it is a plain https address (a typo must not ship a dead button). */
export function feedbackLink(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

export const FEEDBACK_URL = feedbackLink(
  (import.meta.env?.VITE_FEEDBACK_URL as string | undefined) || PAGE,
);
