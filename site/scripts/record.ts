// Run the real `tasmiyah` binary under a pseudo-terminal and capture what it
// prints. A pty makes stdout a TTY, so the CLI keeps its colours on without
// any change to the binary; the width comes from the CLI's own
// TASMIYAH_COLS / TASMIYAH_ROWS overrides.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Hermetic environment for one recording: nothing from the developer's shell
 * (config, NO_COLOR, TASMIYAH_* defaults) leaks into the demo data.
 */
export function RECORD_ENV(cols: number, home: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    TERM: 'xterm-256color',
    HOME: home,
    XDG_CONFIG_HOME: join(home, '.config'),
    TASMIYAH_COLS: String(cols),
    TASMIYAH_ROWS: '200',
    TASMIYAH_FONT: 'standard',
    NO_UPDATE_NOTIFIER: '1',
  };
}

/** POSIX single-quote a word for `sh -c`. */
function shQuote(word: string): string {
  return `'${word.replace(/'/g, `'\\''`)}'`;
}

let sharedHome: string | undefined;
function emptyHome(): string {
  sharedHome ??= mkdtempSync(join(tmpdir(), 'tasmiyah-record-'));
  return sharedHome;
}

/**
 * Run `bin args…` inside `script` (util-linux) at `cols` columns and return
 * its output: ANSI escapes intact, `\r\n` line endings. Rejects with the
 * captured output when the binary exits non-zero.
 */
export function record(bin: string, args: string[], cols: number): Promise<string> {
  const cmd = [resolve(bin), ...args].map(shQuote).join(' ');
  return new Promise((ok, fail) => {
    const child = spawn('script', ['-qec', cmd, '/dev/null'], {
      env: RECORD_ENV(cols, emptyHome()),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on('data', (b: Buffer) => out.push(b));
    child.stderr.on('data', (b: Buffer) => err.push(b));
    child.on('error', fail);
    child.on('close', (code) => {
      const stdout = Buffer.concat(out).toString('utf8');
      if (code === 0) ok(stdout);
      else fail(new Error(`tasmiyah ${args.join(' ')} exited ${code}: ${stdout}${Buffer.concat(err)}`));
    });
  });
}
