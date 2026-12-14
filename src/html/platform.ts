/**
 * Where is the game running? (DR-095)
 *
 * Pure functions over an environment record, so node tests can feed them
 * user agents. `readEnv()` builds the record from the real window.
 */
export interface PlatformEnv {
  userAgent: string;
  /** `navigator.platform`. */
  platform: string;
  maxTouchPoints: number;
  /** `navigator.standalone`, set by iOS Safari for a home-screen launch. */
  navigatorStandalone: boolean;
  /** Does `(display-mode: standalone | fullscreen)` match? */
  displayModeApp: boolean;
  /** Does the page have the element Fullscreen API? iPhone Safari does not. */
  fullscreenApi: boolean;
}

export function readEnv(): PlatformEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  const mq = (q: string) => !!window.matchMedia?.(q).matches;
  return {
    userAgent: nav.userAgent,
    platform: nav.platform ?? '',
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    navigatorStandalone: nav.standalone === true,
    displayModeApp: mq('(display-mode: standalone)') || mq('(display-mode: fullscreen)'),
    fullscreenApi: typeof document.documentElement.requestFullscreen === 'function',
  };
}

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isIos(env: PlatformEnv = readEnv()): boolean {
  if (/iPhone|iPad|iPod/.test(env.userAgent)) return true;
  return env.platform === 'MacIntel' && env.maxTouchPoints > 1;
}

/** Launched from the home screen: no fullscreen or install button is needed (DR-095). */
export function isStandalone(env: PlatformEnv = readEnv()): boolean {
  return env.navigatorStandalone || env.displayModeApp;
}

/** True when the fullscreen button must open the Add-to-Home-Screen sheet instead (iPhone Safari). */
export function needsInstallHint(env: PlatformEnv = readEnv()): boolean {
  return isIos(env) && !env.fullscreenApi && !isStandalone(env);
}
