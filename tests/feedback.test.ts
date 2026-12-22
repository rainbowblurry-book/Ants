/** The "Send feedback" link (OVR-049): only a plain https page counts, else the row stays hidden. */
import { describe, expect, it } from 'vitest';
import { feedbackLink } from '../src/game/feedback.ts';

describe('feedback link (OVR-049)', () => {
  it('takes a plain https page', () => {
    expect(feedbackLink('https://example.com/ants')).toBe('https://example.com/ants');
    expect(feedbackLink('  https://example.com/ants\n')).toBe('https://example.com/ants');
  });

  it('is null for no page, a typo, and anything that is not https', () => {
    for (const bad of [
      undefined,
      '',
      'example.com/ants',
      'http://example.com/ants',
      'javascript:alert(1)',
      'https://user:secret@example.com/',
    ])
      expect(feedbackLink(bad), String(bad)).toBeNull();
  });
});
