import { describe, expect, it } from 'vitest';
import { composeCommand, DEFAULT_STATE, parseCommand, type DemoState } from './command';
import { P } from '../test/fixtures';

const run = (state: Partial<DemoState> = {}, extra: { random?: boolean; noColor?: boolean } = {}) => ({
  kind: 'run', state: { ...DEFAULT_STATE, ...state }, random: false, noColor: false, ...extra,
});
const demoError = (line: string) => {
  const r = parseCommand(line, P);
  expect(r.kind).toBe('demo-error');
  return r.kind === 'demo-error' ? r.message : '';
};

describe('parseCommand', () => {
  it('bare tasmiyah runs the defaults', () => expect(parseCommand('tasmiyah', P)).toEqual(run()));
  it('empty line', () => expect(parseCommand('   ', P)).toEqual({ kind: 'empty' }));
  it('clear', () => expect(parseCommand('clear', P)).toEqual({ kind: 'clear' }));

  it('other programs get a demo line', () =>
    expect(demoError('ls -la')).toBe('demo: this demo only knows `tasmiyah` — install it to try `ls` for real'));
  it('is case-sensitive like a shell', () => expect(parseCommand('  TASMIYAH', P).kind).toBe('demo-error'));

  it('quoted values, --flag=value, extra spaces', () =>
    expect(parseCommand('  tasmiyah   -p "Mā shāʾ Allāh"  --theme=ocean', P)).toEqual(run({ phrase: 4, theme: 'ocean' })));
  it('backslash-escaped spaces, like a shell', () =>
    expect(parseCommand('tasmiyah -p Mā\\ shāʾ\\ Allāh', P)).toEqual(run({ phrase: 4 })));
  it('backslash escapes inside double quotes', () =>
    expect(demoError('tasmiyah -p "x\\"y"')).toBe("demo: no phrase called 'x\"y' — try `tasmiyah --list`"));
  it('backslashes are literal inside single quotes', () =>
    expect(demoError("tasmiyah -p 'x\\y'")).toBe("demo: no phrase called 'x\\y' — try `tasmiyah --list`"));
  it('single quotes', () => expect(parseCommand("tasmiyah --phrase 'all'", P)).toEqual(run({ phrase: 3 })));
  it('-pVALUE', () => expect(parseCommand('tasmiyah -p1', P)).toEqual(run({ phrase: 1 })));
  it('--phrase=1', () => expect(parseCommand('tasmiyah --phrase=1', P)).toEqual(run({ phrase: 1 })));
  it('-s and --style', () => {
    expect(parseCommand('tasmiyah -s classic', P)).toEqual(run({ style: 'classic' }));
    expect(parseCommand('tasmiyah --style=minimal', P)).toEqual(run({ style: 'minimal' }));
  });
  it('-t and --translation', () => {
    expect(parseCommand('tasmiyah -t', P)).toEqual(run({ translation: true }));
    expect(parseCommand('tasmiyah --translation', P)).toEqual(run({ translation: true }));
  });
  it('clustered booleans', () => expect(parseCommand('tasmiyah -rn', P)).toEqual(run({}, { random: true, noColor: true })));
  it('--no-color', () => expect(parseCommand('tasmiyah --no-color', P)).toEqual(run({}, { noColor: true })));

  it('list / help / version, with precedence help > version > list', () => {
    expect(parseCommand('tasmiyah -l', P)).toEqual({ kind: 'list', noColor: false });
    expect(parseCommand('tasmiyah --list -n', P)).toEqual({ kind: 'list', noColor: true });
    expect(parseCommand('tasmiyah --version --list', P)).toEqual({ kind: 'version', noColor: false });
    expect(parseCommand('tasmiyah -V', P)).toEqual({ kind: 'version', noColor: false });
    expect(parseCommand('tasmiyah -l -h', P)).toEqual({ kind: 'help', noColor: false });
    expect(parseCommand('tasmiyah --help', P)).toEqual({ kind: 'help', noColor: false });
  });

  it('doctor', () => expect(parseCommand('tasmiyah doctor', P)).toEqual({ kind: 'doctor' }));

  it('--random with --phrase', () =>
    expect(demoError('tasmiyah -r -p 1')).toBe("demo: --random and --phrase can't be used together"));
  it('unknown phrase', () =>
    expect(demoError('tasmiyah -p xyz')).toBe("demo: no phrase called 'xyz' — try `tasmiyah --list`"));
  it('out-of-range phrase', () =>
    expect(demoError('tasmiyah -p 99')).toBe("demo: no phrase called '99' — try `tasmiyah --list`"));
  it('bad style value', () => expect(demoError('tasmiyah -s fancy')).toBe('demo: --style takes centered, classic or minimal'));
  it('bad theme value', () => expect(demoError('tasmiyah --theme neon')).toBe('demo: --theme takes gold, ocean, rose or mono'));
  it('missing value', () => expect(demoError('tasmiyah --theme')).toBe('demo: --theme takes gold, ocean, rose or mono'));
  it('flags that need a real install', () => {
    expect(demoError('tasmiyah --font nerd')).toBe('demo: `--font` works once you install tasmiyah');
    expect(demoError('tasmiyah --arabic=shaped')).toBe('demo: `--arabic` works once you install tasmiyah');
    expect(demoError('tasmiyah --no-vcenter')).toBe('demo: `--no-vcenter` works once you install tasmiyah');
  });
  it('flags the real CLI doesn\'t have', () => {
    expect(demoError('tasmiyah hello')).toBe("demo: tasmiyah doesn't take `hello` — try `tasmiyah --help`");
    expect(demoError('tasmiyah --Help')).toBe("demo: tasmiyah doesn't take `--Help` — try `tasmiyah --help`");
    expect(demoError('tasmiyah --no-color=true')).toBe("demo: tasmiyah doesn't take `--no-color=true` — try `tasmiyah --help`");
    expect(demoError('tasmiyah -x')).toBe("demo: tasmiyah doesn't take `-x` — try `tasmiyah --help`");
  });
  it('repeated flags are refused, like the CLI', () => {
    expect(demoError('tasmiyah -s classic -s minimal')).toBe('demo: --style can only be given once');
    expect(demoError('tasmiyah -p 1 --phrase 2')).toBe('demo: --phrase can only be given once');
    expect(demoError('tasmiyah -r -r')).toBe('demo: --random can only be given once');
  });
  it('-p=1 means phrase 1, like clap', () => expect(parseCommand('tasmiyah -p=1', P)).toEqual(run({ phrase: 1 })));
  it('bad values are refused even with --list', () =>
    expect(demoError('tasmiyah --list --style bogus')).toBe('demo: --style takes centered, classic or minimal'));
  it('--list wins over doctor, like the CLI', () =>
    expect(parseCommand('tasmiyah --list doctor', P)).toEqual({ kind: 'list', noColor: false }));
  it('unterminated quote never throws', () => expect(parseCommand('tasmiyah -p "Mā', P).kind).toBe('demo-error'));
});

describe('composeCommand', () => {
  it('omits defaults', () => expect(composeCommand(DEFAULT_STATE, P)).toBe('tasmiyah'));
  it('uses slugs and a fixed flag order', () => {
    expect(composeCommand({ phrase: 1, style: 'centered', theme: 'ocean', translation: false }, P))
      .toBe('tasmiyah --phrase alhamdulillah --theme ocean');
    expect(composeCommand({ phrase: 2, style: 'minimal', theme: 'rose', translation: true }, P))
      .toBe('tasmiyah --phrase subhanallah --style minimal --theme rose -t');
  });
  it('round-trips every state', () => {
    for (const phrase of P.map((p) => p.index))
      for (const style of ['centered', 'classic', 'minimal'] as const)
        for (const theme of ['gold', 'ocean', 'rose', 'mono'] as const)
          for (const translation of [false, true]) {
            const s: DemoState = { phrase, style, theme, translation };
            const r = parseCommand(composeCommand(s, P), P);
            expect(r.kind === 'run' && r.state).toEqual(s);
          }
  });
});
