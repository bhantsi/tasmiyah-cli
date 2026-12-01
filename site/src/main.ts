import './styles.css';
import { mountTerminal } from './demo/terminal';
import { mountControls } from './demo/controls';
import { announcement } from './demo/announce';
import type { Manifest, PhraseOutputs } from './demo/data';
import '@fontsource/reem-kufi/arabic-600.css';
import '@fontsource/reem-kufi/600.css';
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import { codeBlock, mountInstallPanel, type InstallPanel } from './install/panel';
import { detectOs, heroCommand } from './install/snippets';

const base = import.meta.env.BASE_URL;
const getJson = async <T>(path: string): Promise<T> => {
  const res = await fetch(`${base}demo/${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json() as Promise<T>;
};

async function startDemo(panel: InstallPanel): Promise<void> {
  const termEl = document.getElementById('term')!;
  const controlsEl = document.querySelector<HTMLElement>('[data-controls]')!;
  const announce = document.querySelector<HTMLElement>('[data-announce]')!;

  /** Show the screenshot instead of a demo that can't start. */
  const showOffline = () => {
    for (const el of document.querySelectorAll<HTMLElement>('[data-demo-option]')) el.hidden = true;
    termEl.innerHTML = `<p class="demo-offline">The live demo couldn't load. Here's what it looks like:</p>
      <img src="${base}demo.png" alt="tasmiyah output: the Basmala drawn large in Arabic as gold braille-dot art, with its transliteration and English meaning">`;
  };

  let manifest: Manifest;
  let mounted: Awaited<ReturnType<typeof mountTerminal>>;
  try {
    manifest = await getJson<Manifest>('manifest.json');
    mounted = await mountTerminal(termEl, manifest, (i) => getJson<PhraseOutputs>(`p${i}.json`));
  } catch {
    showOffline();
    return;
  }
  const { term, runner } = mounted;

  const controls = mountControls(controlsEl, manifest.phrases, (line) => void runner.run(line, { typed: true }));
  panel.setPhrases(manifest.phrases);
  document.querySelector('[data-version-note]')!.textContent = `The demo replays output recorded from ${manifest.version.replace('tasmiyah-cli ', 'tasmiyah v')}.`;
  runner.onState((s) => {
    controls.set(s);
    panel.setState(s);
    announce.textContent = announcement(s, manifest.phrases);
  });
  if (import.meta.env.DEV) Object.assign(window, { __term: term });
  void runner.run('tasmiyah', { typed: true });
}

const os = detectOs(navigator.userAgent);
const hero = document.querySelector<HTMLElement>('[data-hero-install]')!;
const more = Object.assign(document.createElement('a'), { href: '#install', textContent: 'Other ways to install' });
hero.append(codeBlock(heroCommand(os)), more);
const panel = mountInstallPanel(document.querySelector<HTMLElement>('[data-install-panel]')!, os);
void startDemo(panel);
