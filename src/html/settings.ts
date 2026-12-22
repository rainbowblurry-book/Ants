/**
 * The HTML Settings dialog (DR-170, J34) with the Credits view (DR-174).
 *
 * It fills `#settings` in index.html (the `.overlay` and `.dialog` CSS is
 * there). Real form controls, so focus, keys and screen readers come free.
 * All copy comes from the locale file (`settings.*`, `credits.*`).
 */
import type * as Phaser from 'phaser';
import { FEEDBACK_URL } from '../game/feedback.ts';
import { type StringKey, t } from '../i18n';
import type { SaveService } from '../save/service.ts';
import { canInstall, openInstallSheet, startInstall } from './installSheet';
import { openOverlay } from './overlayKit';
import { needsInstallHint, readEnv } from './platform';
import { buildId, CREDITS, changeSettings, resetTips, type SettingsPatch } from './settingsLogic';

export interface OpenSettingsOptions {
  save: SaveService;
  onClose: () => void;
  game?: Phaser.Game;
}

type Attrs = Record<string, string>;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}

let uid = 0;
const nextId = (p: string) => `${p}-${++uid}`;

const licenceCache = new Map<string, string>();

async function fetchLicence(file: string): Promise<string> {
  const hit = licenceCache.get(file);
  if (hit !== undefined) return hit;
  const res = await fetch(`${import.meta.env.BASE_URL}licenses/${file}`);
  if (!res.ok) throw new Error(`licence ${file}: ${res.status}`);
  const text = await res.text();
  licenceCache.set(file, text);
  return text;
}

export function openSettings(opts: OpenSettingsOptions): void {
  const root = document.getElementById('settings');
  if (!root) {
    opts.onClose();
    return;
  }
  const { save } = opts;
  const dialog = h('div', {
    class: 'dialog',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'settings-title',
  });
  let confirmOpen = false;
  let unFullscreen: (() => void) | null = null;

  // ------------------------------------------------------------ builders

  const toggle = (label: string, key: 'assist' | 'relaxedTurns' | 'showTips' | 'leftHanded') => {
    const id = nextId('set');
    const input = h('input', { type: 'checkbox', id });
    input.checked = save.settings[key];
    input.addEventListener('change', () => changeSettings(save, { [key]: input.checked }));
    return h('div', { class: 'row' }, h('label', { for: id }, label), input);
  };

  const slider = (label: string, key: 'music' | 'sfx') => {
    const id = nextId('set');
    const value = h('span', { class: 'value', 'aria-hidden': 'true' }, String(save.settings[key]));
    const input = h('input', {
      type: 'range',
      id,
      min: '0',
      max: '100',
      step: '1',
    });
    input.value = String(save.settings[key]);
    // The value text follows the thumb; the save is written on release.
    input.addEventListener('input', () => {
      value.textContent = input.value;
    });
    input.addEventListener('change', () => changeSettings(save, { [key]: Number(input.value) }));
    return h(
      'div',
      { class: 'row' },
      h('label', { for: id }, label),
      h('div', { class: 'slider' }, input, value),
    );
  };

  /** A group of pressed-state buttons (Auto / On / Off, Normal / Large). */
  const segment = <V extends string>(
    label: string,
    options: readonly (readonly [V, StringKey])[],
    current: V,
    patch: (v: V) => SettingsPatch,
  ) => {
    const group = h('div', { class: 'segment', role: 'group', 'aria-label': label });
    const buttons = options.map(([v, key]) => {
      const b = h('button', { type: 'button', class: 'btn' }, t(key));
      b.setAttribute('aria-pressed', String(v === current));
      b.addEventListener('click', () => {
        changeSettings(save, patch(v));
        for (const [i, o] of options.entries()) {
          buttons[i]?.setAttribute('aria-pressed', String(o[0] === v));
        }
      });
      group.append(b);
      return b;
    });
    return h('div', { class: 'row' }, h('span', {}, label), group);
  };

  // ------------------------------------------------------------ main view

  const renderMain = () => {
    confirmOpen = false;
    unFullscreen?.();
    unFullscreen = null;
    const s = save.settings;

    const close = h('button', { type: 'button', class: 'btn', 'aria-label': t('settings.close') });
    close.textContent = t('settings.close');
    close.style.minWidth = '48px';
    close.style.minHeight = '48px';
    close.addEventListener('click', () => handle.close());
    const head = h(
      'div',
      { class: 'head' },
      h('h2', { id: 'settings-title' }, t('settings.title')),
      close,
    );

    // Feedback (OVR-049): a plain link to the game's page. It sends nothing by itself.
    const feedback: HTMLElement[] = [];
    if (FEEDBACK_URL) {
      const link = h(
        'a',
        {
          class: 'btn',
          href: FEEDBACK_URL,
          target: '_blank',
          rel: 'noopener noreferrer',
          'data-role': 'feedback',
        },
        t('settings.feedback'),
      );
      feedback.push(h('div', { class: 'row' }, h('span', {}, t('settings.feedbackAsk')), link));
    }

    // Sound
    const sound = [
      h('h3', {}, t('settings.sound')),
      slider(t('settings.music'), 'music'),
      slider(t('settings.sfx'), 'sfx'),
    ];

    // Play
    const resetTipsBtn = h('button', { type: 'button', class: 'btn' }, t('settings.resetTips'));
    const tipsNote = h('p', { class: 'note', role: 'status' });
    resetTipsBtn.addEventListener('click', () => {
      resetTips(save);
      tipsNote.textContent = t('settings.tipsDone');
    });
    const play = [
      h('h3', {}, t('settings.play')),
      toggle(t('settings.assist'), 'assist'),
      toggle(t('settings.relaxed'), 'relaxedTurns'),
      toggle(t('settings.tips'), 'showTips'),
      h('div', { class: 'row' }, h('span', {}), resetTipsBtn),
      tipsNote,
      toggle(t('settings.leftHanded'), 'leftHanded'),
    ];

    // Display
    const perfId = nextId('set');
    const perf = h('input', { type: 'checkbox', id: perfId });
    perf.checked = s.performanceMode;
    const reload = h('button', { type: 'button', class: 'btn' }, t('settings.reloadNow'));
    const later = h('button', { type: 'button', class: 'btn' }, t('settings.later'));
    const reloadRow = h('div', { class: 'row', hidden: '' }, reload, later);
    perf.addEventListener('change', () => {
      changeSettings(save, { performanceMode: perf.checked });
      reloadRow.hidden = false;
    });
    reload.addEventListener('click', () => location.reload());
    later.addEventListener('click', () => {
      reloadRow.hidden = true;
      perf.focus();
    });

    const display: HTMLElement[] = [
      h('h3', {}, t('settings.display')),
      segment(
        t('settings.reducedMotion'),
        [
          ['auto', 'settings.auto'],
          ['on', 'settings.on'],
          ['off', 'settings.off'],
        ] as const,
        s.reducedMotion,
        (v) => ({ reducedMotion: v }),
      ),
      segment(
        t('settings.textSize'),
        [
          ['normal', 'settings.normal'],
          ['large', 'settings.large'],
        ] as const,
        s.textSize,
        (v) => ({ textSize: v }),
      ),
      h('div', { class: 'row' }, h('label', { for: perfId }, t('settings.performance')), perf),
      h('p', { class: 'note' }, t('settings.performanceNote')),
      reloadRow,
    ];

    const env = readEnv();
    const standalone = env.navigatorStandalone || env.displayModeApp;
    if (!standalone && (env.fullscreenApi || needsInstallHint(env))) {
      const fs = h('button', { type: 'button', class: 'btn' });
      const root_ = document.documentElement;
      const label = () => {
        fs.textContent = document.fullscreenElement
          ? t('settings.exitFullscreen')
          : t('settings.fullscreen');
      };
      label();
      const onChange = () => {
        label();
        opts.game?.scale.refresh();
      };
      if (env.fullscreenApi) {
        document.addEventListener('fullscreenchange', onChange);
        unFullscreen = () => document.removeEventListener('fullscreenchange', onChange);
        fs.addEventListener('click', () => {
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
            return;
          }
          root_
            .requestFullscreen({ navigationUI: 'hide' })
            .then(() => {
              const o = screen.orientation as ScreenOrientation & {
                lock?: (o: string) => Promise<void>;
              };
              return o?.lock?.('landscape');
            })
            .catch(() => {});
        });
      } else {
        fs.addEventListener('click', () => openInstallSheet(() => fs.focus()));
      }
      display.push(h('div', { class: 'row' }, h('span', {}, t('settings.fullscreen')), fs));
    }
    if (canInstall()) {
      const install = h('button', { type: 'button', class: 'btn' }, t('settings.install'));
      install.addEventListener('click', () => startInstall(() => install.focus()));
      display.push(h('div', { class: 'row' }, h('span', {}, t('settings.install')), install));
    }
    const lang = h(
      'select',
      { id: nextId('set'), disabled: '' },
      h('option', {}, t('settings.languageEnglish')),
    );
    display.push(
      h('div', { class: 'row' }, h('label', { for: lang.id }, t('settings.language')), lang),
    );

    // About
    const creditsBtn = h(
      'button',
      { type: 'button', class: 'btn', 'data-role': 'credits' },
      t('settings.credits'),
    );
    creditsBtn.addEventListener('click', renderCredits);
    const about = [
      h('h3', {}, t('settings.about')),
      h('div', { class: 'row' }, h('span', {}, t('settings.credits')), creditsBtn),
      h('p', { class: 'note' }, t('settings.build', { id: buildId() })),
    ];

    // Danger zone
    const resetBtn = h('button', { type: 'button', class: 'btn danger' }, t('settings.reset'));
    const cancel = h('button', { type: 'button', class: 'btn' }, t('modal.cancel'));
    const erase = h('button', { type: 'button', class: 'btn danger' }, t('settings.erase'));
    const confirm = h(
      'div',
      { class: 'confirm', role: 'alertdialog', 'aria-labelledby': 'confirm-title', hidden: '' },
      h('h3', { id: 'confirm-title' }, t('settings.resetTitle')),
      h('p', {}, t('settings.resetBody')),
      h('div', { class: 'actions' }, cancel, erase),
    );
    const closeConfirm = () => {
      confirm.hidden = true;
      confirmOpen = false;
      resetBtn.focus();
    };
    resetBtn.addEventListener('click', () => {
      confirm.hidden = false;
      confirmOpen = true;
      cancel.focus(); // the safe choice is the default (DR-172)
    });
    cancel.addEventListener('click', closeConfirm);
    erase.addEventListener('click', () => {
      save.reset();
      closeConfirm();
    });
    const danger = [
      h('h3', {}, t('settings.danger')),
      h('div', { class: 'row' }, h('span', {}, t('settings.reset')), resetBtn),
      confirm,
    ];

    dialog.replaceChildren(head, ...feedback, ...sound, ...play, ...display, ...about, ...danger);
    // Escape inside the confirm closes only the confirm.
    onEscapeHook = () => {
      if (confirmOpen) {
        closeConfirm();
        return true;
      }
      return false;
    };
  };

  // ------------------------------------------------------------ credits view

  /** DR-086: leaving Credits puts focus back on the Credits button. */
  const leaveCredits = () => {
    renderMain();
    dialog.querySelector<HTMLElement>('[data-role="credits"]')?.focus();
  };

  const renderCredits = () => {
    unFullscreen?.();
    unFullscreen = null;
    const back = h('button', { type: 'button', class: 'btn' }, t('credits.back'));
    back.addEventListener('click', leaveCredits);
    const head = h(
      'div',
      { class: 'head' },
      h('h2', { id: 'settings-title' }, t('credits.title')),
      back,
    );

    const rows: HTMLElement[] = [];
    const licenceFor = (name: string, file: string, version: string, licence: string) => {
      const btn = h('button', { type: 'button', class: 'btn' }, t('credits.viewLicence'));
      const pre = h('pre', { hidden: '', tabindex: '0' });
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', () => {
        const show = pre.hidden;
        btn.setAttribute('aria-expanded', String(show));
        btn.textContent = show ? t('credits.hideLicence') : t('credits.viewLicence');
        pre.hidden = !show;
        if (show && !pre.textContent) {
          void fetchLicence(file).then(
            (text) => {
              pre.textContent = text;
            },
            () => {
              pre.textContent = t('credits.unavailable');
            },
          );
        }
      });
      const tr = h(
        'tr',
        {},
        h('td', {}, name),
        h('td', {}, version),
        h('td', {}, licence),
        h('td', {}, btn),
      );
      const detail = h('tr', {}, h('td', { colspan: '4' }, pre));
      rows.push(tr, detail);
    };
    for (const c of CREDITS) licenceFor(c.name, c.file, c.version, c.licence);
    licenceFor(t('credits.libraries'), 'THIRD_PARTY.txt', '', '');

    const table = h(
      'table',
      {},
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', {}, t('credits.name')),
          h('th', {}, t('credits.version')),
          h('th', {}, t('credits.licence')),
          h('th', {}),
        ),
      ),
      h('tbody', {}, ...rows),
    );
    dialog.replaceChildren(
      head,
      h('p', {}, t('settings.build', { id: buildId() })),
      h('p', {}, t('credits.madeBy')),
      table,
      h('p', {}, t('credits.original')),
      h('p', {}, t('credits.noAds')),
    );
    onEscapeHook = () => {
      leaveCredits();
      return true;
    };
    back.focus();
  };

  // ------------------------------------------------------------ open

  let onEscapeHook: () => boolean = () => false;
  renderMain();
  const handle = openOverlay({
    root,
    dialog,
    onClose: () => {
      unFullscreen?.();
      unFullscreen = null;
      opts.onClose();
    },
    onEscape: () => onEscapeHook(),
    initialFocus: dialog.querySelector<HTMLElement>('.head .btn'),
  });
}
