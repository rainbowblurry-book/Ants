/**
 * The iPhone "Add to Home Screen" hint sheet (DR-095) and the Android install
 * prompt.
 *
 * iPhone Safari has no element Fullscreen API, so the Title's fullscreen
 * corner button and Settings' Install row open this sheet in `#sheet`. On
 * Android Chrome `beforeinstallprompt` is kept (this module listens as soon as
 * it is imported) and Settings' Install row calls it.
 */
import { t } from '../i18n';
import { openOverlay } from './overlayKit';
import { isIos, isStandalone, needsInstallHint, readEnv } from './platform';

export { isIos, isStandalone, needsInstallHint };

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

let deferred: InstallPromptEvent | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
  });
}

/** Can the Install row do something? Never when already installed (DR-095). */
export function canInstall(): boolean {
  const env = readEnv();
  if (isStandalone(env)) return false;
  return deferred !== null || isIos(env);
}

/** Android: shows the browser prompt. iOS: opens the hint sheet. */
export function startInstall(onClose: () => void): void {
  if (deferred) {
    const p = deferred;
    deferred = null;
    void p.prompt().catch(() => {});
    onClose();
    return;
  }
  openInstallSheet(onClose);
}

/** Opens the hint sheet (butter-100 card, 440 wide, close button 72 high). */
export function openInstallSheet(onClose: () => void): void {
  const root = document.getElementById('sheet');
  if (!root) {
    onClose();
    return;
  }
  const dialog = document.createElement('div');
  dialog.className = 'dialog';
  dialog.style.maxWidth = '440px';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'sheet-title');

  const title = document.createElement('h2');
  title.id = 'sheet-title';
  title.textContent = t('install.title');
  const steps = document.createElement('p');
  steps.textContent = t('install.steps');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn';
  close.style.minHeight = '72px';
  close.style.marginTop = '16px';
  close.textContent = t('install.close');
  dialog.append(title, steps, close);

  const handle = openOverlay({ root, dialog, onClose, initialFocus: close });
  close.addEventListener('click', () => handle.close());
}
