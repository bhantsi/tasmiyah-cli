// A read-only Screen that renders the recorded ANSI output as coloured text
// in a <pre>. Used on phones: lighter than a WebGL terminal and independent
// of the GPU. The element must use `unicode-bidi: bidi-override;
// direction: ltr` so the browser keeps the CLI's pre-shaped Arabic in the
// visual order it was printed in.
import type { Screen } from './runner';

/** xterm.js's default 16-colour palette, so phones match the desktop terminal. */
const PALETTE = [
  '#2e3436', '#cc0000', '#4e9a06', '#c4a000', '#3465a4', '#75507b', '#06989a', '#d3d7cf',
  '#555753', '#ef2929', '#8ae234', '#fce94f', '#729fcf', '#ad7fa8', '#34e2e2', '#eeeeec',
];

function xterm256(n: number): string {
  if (n < 16) return PALETTE[n];
  if (n >= 232) {
    const v = 8 + (n - 232) * 10;
    return `rgb(${v}, ${v}, ${v})`;
  }
  const i = n - 16;
  const level = (x: number) => (x === 0 ? 0 : 55 + x * 40);
  return `rgb(${level(Math.floor(i / 36))}, ${level(Math.floor(i / 6) % 6)}, ${level(i % 6)})`;
}

type Sgr = { fg?: string; bold?: boolean; dim?: boolean; italic?: boolean; underline?: boolean };

function applySgr(sgr: Sgr, params: number[]): Sgr {
  const s = { ...sgr };
  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    if (p === 0) Object.keys(s).forEach((k) => delete s[k as keyof Sgr]);
    else if (p === 1) s.bold = true;
    else if (p === 2) s.dim = true;
    else if (p === 3) s.italic = true;
    else if (p === 4) s.underline = true;
    else if (p === 22) { s.bold = false; s.dim = false; }
    else if (p === 23) s.italic = false;
    else if (p === 24) s.underline = false;
    else if (p >= 30 && p <= 37) s.fg = PALETTE[p - 30];
    else if (p >= 90 && p <= 97) s.fg = PALETTE[p - 90 + 8];
    else if (p === 39) delete s.fg;
    else if (p === 38 && params[i + 1] === 5) { s.fg = xterm256(params[i + 2] ?? 0); i += 2; }
    else if (p === 38 && params[i + 1] === 2) {
      s.fg = `rgb(${params[i + 2] ?? 0}, ${params[i + 3] ?? 0}, ${params[i + 4] ?? 0})`;
      i += 4;
    }
  }
  return s;
}

const ARABIC = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

const plain = (s: Sgr) => !s.fg && !s.bold && !s.dim && !s.italic && !s.underline;

export class PreScreen implements Screen {
  private sgr: Sgr = {};
  /** Nodes on the line the cursor is on, so erase-line can remove them. */
  private line: Node[] = [];

  constructor(private pre: HTMLElement) {}

  clear(): void {
    this.pre.replaceChildren();
    this.line = [];
  }

  write(data: string): void {
    // CSI sequences, CRLF, lone CR, backspace, or a run of plain text.
    const re = /\x1b\[([0-9;]*)([A-Za-z])|\r\n|\n|\r|\x08|[^\x1b\r\n\x08]+/g;
    for (const m of data.matchAll(re)) {
      const tok = m[0];
      if (m[2] !== undefined) {
        if (m[2] === 'm') this.sgr = applySgr(this.sgr, (m[1] || '0').split(';').map(Number));
        else if (m[2] === 'K' && m[1] === '2') this.eraseLine();
      } else if (tok === '\r\n' || tok === '\n') {
        this.pre.append('\n');
        this.line = [];
      } else if (tok === '\r') {
        // Only ever followed by erase-line in our output; nothing to do.
      } else if (tok === '\x08') {
        this.backspace();
      } else {
        this.text(tok);
      }
    }
    this.pre.scrollTop = this.pre.scrollHeight;
  }

  /**
   * Arabic glyphs don't all advance exactly one cell in the browser, so each
   * Arabic grapheme (letter + its marks) gets a fixed one-cell box; other
   * text flows normally in the monospace font.
   */
  private text(t: string): void {
    if (!ARABIC.test(t)) return this.run(t);
    let pending = '';
    for (const { segment } of GRAPHEMES.segment(t)) {
      if (!ARABIC.test(segment)) { pending += segment; continue; }
      if (pending) { this.run(pending); pending = ''; }
      const cell = this.styled(segment);
      cell.classList.add('cell');
      this.pre.append(cell);
      this.line.push(cell);
    }
    if (pending) this.run(pending);
  }

  private styled(t: string): HTMLSpanElement {
    const span = document.createElement('span');
    span.dataset.sgr = JSON.stringify(this.sgr);
    if (this.sgr.fg) span.style.color = this.sgr.fg;
    if (this.sgr.bold) span.style.fontWeight = 'bold';
    if (this.sgr.dim) span.style.opacity = '0.6';
    if (this.sgr.italic) span.style.fontStyle = 'italic';
    if (this.sgr.underline) span.style.textDecoration = 'underline';
    span.textContent = t;
    return span;
  }

  private run(t: string): void {
    const last = this.line.at(-1);
    if (plain(this.sgr)) {
      if (last instanceof Text) { last.appendData(t); return; }
      const node = document.createTextNode(t);
      this.pre.append(node);
      this.line.push(node);
      return;
    }
    if (last instanceof HTMLSpanElement && !last.classList.contains('cell') && last.dataset.sgr === JSON.stringify(this.sgr)) {
      last.append(t);
      return;
    }
    const span = this.styled(t);
    this.pre.append(span);
    this.line.push(span);
  }

  private eraseLine(): void {
    for (const n of this.line) n.parentNode?.removeChild(n);
    this.line = [];
  }

  private backspace(): void {
    const last = this.line.at(-1);
    if (!last?.textContent) return;
    const chars = [...last.textContent];
    chars.pop();
    if (chars.length === 0) { last.parentNode?.removeChild(last); this.line.pop(); }
    else last.textContent = chars.join('');
  }
}
