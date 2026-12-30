// iOS の下限（v0.13.20）: アプリは iOS 15.0 から動くと申告している（ios/App の IPHONEOS_DEPLOYMENT_TARGET）。それより新しい書き方が 1 つでも混ざると、古い iPhone では本体が読めず真っ黒になる
// （後読みの正規表現は読み取りの時に落ちる・Canvas の roundRect は呼んだ時に落ちる）。言語の側の新しい関数（Array.at など）は tsconfig の lib が ES2020 なので型の検査で止まる＝ここは型で止まらない物だけ。
// 読めなかった時の一言（pwa/load-failure）もここで見る。
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []; });
/** 字 → いつから（Safari） */
const TOO_NEW: readonly (readonly [string | RegExp, string])[] = [
  ['(?<=', '後読み 16.4'], ['(?<!', '後読み 16.4'], ['roundRect(', 'Canvas roundRect 16.0'], ['structuredClone(', '15.4'], ['new OffscreenCanvas', '16.4'], ['createConicGradient(', '16.1'], ['randomUUID(', '15.4'],
  [/\b(?:c|ctx|g|context)\.filter\s*=(?!=)/, 'Canvas の filter は Safari に無い'], [/\b(?:c|ctx|g|context)\.(?:letterSpacing|wordSpacing|fontKerning)\s*=(?!=)/, 'Canvas の字の間は Safari に無い'],
];

describe('iOS 15 で読めない書き方を使わない（tests/ios-floor）', () => {
  it('申告している下限は 15.0（上げる時は下の表も見直す）', () => {
    const at = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8').match(/IPHONEOS_DEPLOYMENT_TARGET = [\d.]+/g)!;
    expect(new Set(at)).toEqual(new Set(['IPHONEOS_DEPLOYMENT_TARGET = 15.0']));
    expect((JSON.parse(readFileSync('tsconfig.json', 'utf8')) as { compilerOptions: { lib: string[] } }).compilerOptions.lib).toEqual(['ES2020', 'DOM', 'DOM.Iterable']);
  });
  it('src のどの file にも無い', () => {
    const bad: string[] = [];
    for (const f of files('src')) {
      const s = readFileSync(f, 'utf8');
      for (const [k, since] of TOO_NEW) if (typeof k === 'string' ? s.includes(k) : k.test(s)) bad.push(`${f}: ${String(k)}（${since}）`);
    }
    expect(bad).toEqual([]);
  });
});

describe('本体を読めなかった時の一言（pwa/load-failure）', () => {
  afterEach(() => vi.unstubAllGlobals());
  const show = async (saved: string | null, langs: readonly string[]): Promise<{ text: string; made: number }> => {
    let made = 0;
    let el: { id: string; textContent: string; style: { cssText: string } } | null = null;
    vi.stubGlobal('window', { localStorage: { getItem: () => saved }, navigator: { languages: langs } });
    const doc = { getElementById: (id: string) => (el && el.id === id ? el : null), createElement: () => { made++; return (el = { id: '', textContent: '', style: { cssText: '' } }); }, body: { appendChild: (p: unknown) => p } };
    const m = (await import(/* @vite-ignore */ ['..', 'src', 'pwa', 'load-failure'].join('/'))) as { showLoadFailure(d: unknown): string };
    m.showLoadFailure(doc);
    m.showLoadFailure(doc);
    return { text: el!.textContent, made };
  };
  it('保存した言語、無ければ端末の言語で 1 行だけ（2 度呼んでも 1 つ）', async () => {
    expect(await show(null, ['ja-JP'])).toEqual({ text: '読み込みに失敗しました。アプリを閉じて開き直してください。', made: 1 });
    expect(await show(null, ['en-US'])).toEqual({ text: 'Loading failed. Close the app and open it again.', made: 1 });
    expect((await show('ja', ['en-US'])).text).toMatch(/^読み込み/);
    const { setLang } = (await import(/* @vite-ignore */ ['..', 'src', 'i18n', 'lang'].join('/'))) as { setLang(l: string): void };
    setLang('ja');
  });
});
