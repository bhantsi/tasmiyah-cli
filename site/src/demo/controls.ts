// The guided side of the demo: phrase library, style, theme, -t and random.
// Every change becomes a typed command in the terminal; commands typed by
// hand flow back here through Runner.onState.
import { composeCommand, DEFAULT_STATE, STYLES, THEMES, type DemoState } from './command';
import type { PhraseMeta } from './phrases';

export type Controls = { set(state: DemoState): void; state(): DemoState };

export function mountControls(
  root: HTMLElement,
  phrases: PhraseMeta[],
  onCommand: (line: string, state: DemoState) => void,
): Controls {
  let state: DemoState = { ...DEFAULT_STATE };

  const phraseList = root.querySelector<HTMLElement>('[data-phrases]')!;
  phraseList.replaceChildren(
    ...phrases.map((p) => {
      const label = document.createElement('label');
      label.className = 'phrase';
      label.innerHTML = `
        <input type="radio" name="phrase" value="${p.index}">
        <span class="phrase-ar" lang="ar" dir="rtl"></span>
        <span class="phrase-tr"></span>
        <span class="phrase-en"></span>`;
      label.querySelector('.phrase-ar')!.textContent = p.arabic;
      label.querySelector('.phrase-tr')!.textContent = p.translit;
      label.querySelector('.phrase-en')!.textContent = p.english;
      return label;
    }),
  );

  const chips = (name: 'style' | 'theme', values: readonly string[]) =>
    root.querySelector<HTMLElement>(`[data-${name}s]`)!.replaceChildren(
      ...values.map((v) => {
        const label = document.createElement('label');
        label.className = `chip chip-${name}-${v}`;
        label.innerHTML = `<input type="radio" name="${name}" value="${v}"><span>${v}</span>`;
        return label;
      }),
    );
  chips('style', STYLES);
  chips('theme', THEMES);

  const translation = root.querySelector<HTMLInputElement>('input[name="translation"]')!;
  const radios = (name: string) => [...root.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];

  const render = () => {
    for (const r of radios('phrase')) r.checked = Number(r.value) === state.phrase;
    for (const r of radios('style')) r.checked = r.value === state.style;
    for (const r of radios('theme')) r.checked = r.value === state.theme;
    translation.checked = state.translation;
    translation.disabled = state.style !== 'minimal';
  };

  const emit = () => onCommand(composeCommand(state, phrases), state);
  root.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'phrase') state = { ...state, phrase: Number(t.value) };
    else if (t.name === 'style') state = { ...state, style: t.value as DemoState['style'] };
    else if (t.name === 'theme') state = { ...state, theme: t.value as DemoState['theme'] };
    else if (t.name === 'translation') state = { ...state, translation: t.checked };
    else return;
    render();
    emit();
  });
  root.querySelector<HTMLButtonElement>('[data-random]')!.addEventListener('click', () => {
    const parts = ['tasmiyah', '--random'];
    if (state.style !== DEFAULT_STATE.style) parts.push('--style', state.style);
    if (state.theme !== DEFAULT_STATE.theme) parts.push('--theme', state.theme);
    if (state.translation) parts.push('-t');
    onCommand(parts.join(' '), state);
  });

  render();
  return {
    set(s) {
      state = { ...s };
      render();
    },
    state: () => state,
  };
}
