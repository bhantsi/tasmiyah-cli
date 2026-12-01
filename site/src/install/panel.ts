// "Make it yours": OS tabs → install steps, shell tabs → rc line, and a
// config.toml that follows whatever the visitor picked in the demo.
import { DEFAULT_STATE, type DemoState } from '../demo/command';
import type { PhraseMeta } from '../demo/phrases';
import { copyText } from './copy';
import {
  OSES, SHELLS, configPath, configToml, defaultShell, installSteps, rcSnippet,
  type Os, type Shell,
} from './snippets';

export type InstallPanel = { setState(s: DemoState): void; setPhrases(p: PhraseMeta[]): void };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

/**
 * A code block with a copy button. The outcome shows on the button and is
 * announced through the page's `[data-copy-status]` live region.
 */
export function codeBlock(code: string): HTMLElement {
  const pre = el('pre', { className: 'code' }, el('code', { textContent: code }));
  const button = el('button', { type: 'button', className: 'copy', textContent: 'Copy' });
  button.addEventListener('click', async () => {
    const how = await copyText(code, pre.querySelector('code')!);
    button.textContent = how === 'copied' ? 'Copied ✓' : 'Press Ctrl/⌘+C';
    const status = document.querySelector('[data-copy-status]');
    if (status) status.textContent = how === 'copied' ? 'Copied to clipboard.' : 'Selected — press Ctrl/⌘+C to copy.';
    setTimeout(() => (button.textContent = 'Copy'), 2500);
  });
  return el('div', { className: 'code-block' }, pre, button);
}

/** A row of pressed-state buttons (one per OS or shell). */
function tabs<T extends string>(label: string, items: { id: T; label: string }[], current: T, onPick: (id: T) => void): HTMLElement {
  const list = el('div', { className: 'tabs' });
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', label);
  for (const it of items) {
    const b = el('button', { type: 'button', textContent: it.label });
    b.setAttribute('aria-pressed', String(it.id === current));
    b.addEventListener('click', () => {
      const hadFocus = document.activeElement === b;
      onPick(it.id);
      // The row was re-rendered; keep keyboard users on the button they pressed.
      if (hadFocus)
        document.querySelector<HTMLButtonElement>(`[role="group"][aria-label="${label}"] [aria-pressed="true"]`)?.focus();
    });
    list.append(b);
  }
  return list;
}

export function mountInstallPanel(root: HTMLElement, os: Os): InstallPanel {
  let state: DemoState = { ...DEFAULT_STATE };
  let phrases: PhraseMeta[] = [];
  let shell: Shell = defaultShell(os);

  const installCol = root.querySelector<HTMLElement>('[data-install]')!;
  const rcCol = root.querySelector<HTMLElement>('[data-rc]')!;
  const configCol = root.querySelector<HTMLElement>('[data-config]')!;

  const renderInstall = () => {
    installCol.replaceChildren(
      tabs('Operating system', OSES, os, (id) => { os = id; shell = defaultShell(id); renderAll(); }),
      ...installSteps(os).map((s) =>
        el('div', { className: 'step' },
          el('h4', { textContent: s.title }),
          ...(s.code ? [codeBlock(s.code)] : []),
          ...(s.links ?? []).map((l) => el('p', {}, el('a', { className: 'download', href: l.href, textContent: l.text }))),
          ...(s.notes ? [el('ol', {}, ...s.notes.map((n) => el('li', { textContent: n })))] : []),
        ),
      ),
    );
  };

  const renderRc = () => {
    const rc = rcSnippet(shell);
    rcCol.replaceChildren(
      tabs('Shell', SHELLS, shell, (id) => { shell = id; renderRc(); }),
      el('p', {}, 'Add this to ', el('code', { textContent: rc.file }), ':'),
      codeBlock(rc.code),
      ...(rc.note ? [el('p', { className: 'muted', textContent: rc.note })] : []),
    );
  };

  const renderConfig = () => {
    const toml = phrases.length ? configToml(state, phrases) : '';
    configCol.replaceChildren(
      el('p', {}, 'Save as ', el('code', { textContent: configPath(os) }), ':'),
      toml
        ? codeBlock(toml)
        : el('p', { className: 'muted', textContent: 'You picked the defaults — no config file needed. Change the phrase, style or theme in the demo and it shows up here.' }),
    );
  };

  const renderAll = () => { renderInstall(); renderRc(); renderConfig(); };
  renderAll();
  return {
    setState(s) { state = s; renderConfig(); },
    setPhrases(p) { phrases = p; renderConfig(); },
  };
}
