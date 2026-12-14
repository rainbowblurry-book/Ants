/**
 * Strings (DR-087, DR-196). All UI copy comes from the locale file, with
 * `{name}` placeholders.
 *
 * `en-XA` is the pseudo-locale for UI.md §6 check 4: every string grows by
 * 40% (vowels are doubled, so only characters the bitmap fonts already hold
 * are used), and placeholders stay as they are. A test run with
 * `?lang=en-XA` walks every screen and fails on overflow.
 */
import en from './en.json';

export type StringKey = Exclude<keyof typeof en, '_note'>;

export const PSEUDO = 'en-XA';

const base: Record<string, string> = en;
let pseudo = false;

const VOWELS = 'aeiouAEIOU';

/** +40%: doubles vowels (then consonants) until the text is 1.4 times as long. Pure. */
export function pseudoLocalise(text: string): string {
  const parts = text.split(/(\{[a-zA-Z]+\})/);
  const letters = parts.reduce((n, p) => (p.startsWith('{') ? n : n + p.length), 0);
  let extra = Math.ceil(letters * 0.4);
  const grow = (word: string, vowels: boolean): string => {
    let out = '';
    for (const ch of word) {
      out += ch;
      const isLetter = /[A-Za-z]/.test(ch);
      const isVowel = VOWELS.includes(ch);
      if (extra > 0 && isLetter && isVowel === vowels) {
        out += ch.toLowerCase();
        extra--;
      }
    }
    return out;
  };
  // First pass doubles vowels, a second pass doubles consonants if more room is needed.
  const first = parts.map((p) => (p.startsWith('{') ? p : grow(p, true)));
  if (extra <= 0) return first.join('');
  return first.map((p) => (p.startsWith('{') ? p : grow(p, false))).join('');
}

export function setLocale(code: string): void {
  pseudo = code === PSEUDO;
}

export function isPseudo(): boolean {
  return pseudo;
}

export function t(key: StringKey, params: Record<string, string | number> = {}): string {
  const raw = base[key];
  if (raw === undefined) throw new Error(`i18n: no string "${key}"`);
  const text = pseudo ? pseudoLocalise(raw) : raw;
  return text.replace(/\{([a-zA-Z]+)\}/g, (_m, name: string) => {
    const v = params[name];
    return v === undefined ? `{${name}}` : String(v);
  });
}

/** Every string, for the font bake charset and tests. */
export function allStrings(): string[] {
  return Object.entries(base)
    .filter(([k]) => !k.startsWith('_'))
    .map(([, v]) => v);
}
