// HUD の 1 枚の絵（v0.13.20。assets/hud-atlas*・hud-glyphs・hud-icons*・hud-pad-*・hud-silhouettes）: 小さい仕事に分けて焼く・枠が重ならず絵の内・日本語と英語で同じ枠の組・
// 部品が引く枠はみなあり（字の抜けが無い）、誰も引かない枠を焼かない・言語を替えれば焼き直す。Canvas は幅だけ分かる偽物（絵の中身は scripts と画面写しで見る）。
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_WORDS } from '../src/config/hud-card-config';
import { HUD_ATLAS_W, HUD_WORDS, NUM_CHARS, NUM_PX, UNITS } from '../src/config/hud-atlas-config';
import { HUD_WORDS_EN } from '../src/i18n/en/hud-words';
import { setLang } from '../src/i18n/lang';
import { textWidthPx } from './pt-ui-kit';

interface Frame { w: number; h: number; u0: number; v0: number; u1: number; v1: number }
interface Atlas { canvas: { width: number; height: number }; frames: ReadonlyMap<string, Frame> }
const at = (...p: string[]): string => ['..', 'src', ...p].join('/');
const { hudAtlasWork } = (await import(/* @vite-ignore */ at('assets', 'hud-atlas-build'))) as { hudAtlasWork(k: number): Generator<void, Atlas> };
const art = (await import(/* @vite-ignore */ at('assets', 'hud-atlas'))) as { hasHudArt(g: unknown): boolean; hudArtWork(g: unknown): Generator<void>; ensureHudAtlas(s: unknown): Atlas };
const { SIL_OF } = (await import(/* @vite-ignore */ at('assets', 'hud-silhouettes'))) as { SIL_OF: Record<number, string> };

/** 何でも受ける 2D の偽物: 字の幅だけ font の px から */
function fakeCanvas(): unknown {
  const grad = { addColorStop: (): void => undefined };
  const state: Record<string, unknown> = { font: '10px x' };
  const ctx = new Proxy(state, {
    get: (s, k: string) => (k in s ? s[k] : k === 'measureText' ? (t: string) => ({ width: textWidthPx(t, Number(/(\d+(?:\.\d+)?)px/.exec(String(s.font))![1])) }) : /Gradient$/.test(k) ? () => grad : k === 'createPattern' ? () => ({}) : k === 'getTransform' ? () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) : () => undefined),
    set: (s, k: string, v) => ((s[k] = v), true),
  });
  return { width: 0, height: 0, getContext: () => ctx };
}
beforeEach(() => void vi.stubGlobal('document', { createElement: fakeCanvas }));
afterEach(() => {
  setLang('ja');
  vi.unstubAllGlobals();
});
function bake(k: number): { a: Atlas; steps: number } {
  const g = hudAtlasWork(k);
  let steps = 1;
  for (let r = g.next(); ; r = g.next(), steps++) if (r.done) return { a: r.value, steps };
}

describe('焼き方', () => {
  for (const k of [1, 1.6375, 3]) {
    it(`描画 ${k} 倍: 枠は絵の内で互いに重ならず、iPhone の GPU の 4096 px に収まる・仕事は部品ごとに切れる`, () => {
      const { a, steps } = bake(k);
      const { width: W, height: H } = a.canvas;
      expect(W).toBe(HUD_ATLAS_W);
      expect(H).toBeLessThanOrEqual(4096);
      expect(steps).toBeGreaterThan(a.frames.size);
      const f = [...a.frames].map(([n, q]) => [n, q.u0 * W, q.v0 * H, q.u1 * W, q.v1 * H] as const);
      for (const [n, x0, y0, x1, y1] of f) expect(x0 >= 1 && y0 >= 1 && x1 <= W && y1 <= H && x1 - x0 >= 1 && y1 - y0 >= 1, n).toBe(true);
      for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) {
        const [p, q] = [f[i]!, f[j]!];
        expect(p[1] < q[3] && p[3] > q[1] && p[2] < q[4] && p[4] > q[2], `${p[0]} と ${q[0]}`).toBe(false);
      }
    });
  }
  it('日本語と英語で同じ枠の組（どちらの言語でも字の抜けが無い）', () => {
    const ja = [...bake(1).a.frames.keys()].sort();
    setLang('en');
    const none = Object.entries(HUD_WORDS_EN).filter(([, t]) => t === '').map(([k]) => `w-${k}`); // 英語で出さない語（「N 本」の本＝英語は ×N）は焼かない
    expect(none).toEqual(['w-shots']);
    expect([...bake(1).a.frames.keys(), ...none].sort()).toEqual(ja);
    for (const k of Object.keys(HUD_WORDS)) expect(ja).toContain(`w-${k}`);
    for (const k of Object.keys(CARD_WORDS)) expect(ja).toContain(`c-${k}`);
    for (let s = 0; s < NUM_PX.length; s++) for (const ch of NUM_CHARS) expect(ja).toContain(`n${s}${ch}`);
  });
});

describe('部品が引く枠', () => {
  /** HUD の部品の源の文（注釈を除く）から、引く枠の名を集める */
  const src = ['src/ui', 'src/systems'].flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`)).map((p) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')).filter((s) => s.includes('HudFrame') || s.includes('EdgeMarker'));
  const all = (re: RegExp): string[] => src.flatMap((s) => [...s.matchAll(re)].map((m) => m[1]!));
  const inFace = (re: RegExp, helper: RegExp): string[] => src.filter((s) => helper.test(s)).flatMap((s) => [...s.matchAll(re)].map((m) => m[1]!));
  const plain = [
    ...all(/frameOf\('([\w-]+)'\)/g), ...inFace(/\bf\('([\w-]+)'\)/g, /const f = \(n: string\)/), ...all(/\bsign: '([\w-]+)'/g), 'home', 'coast', 'ship', // 端の印の既定の形
    ...Object.values(SIL_OF), ...['zoom', 'silent', 'fast', 'pano'].map((k) => `i-${k}`), ...Array.from({ length: 8 }, (_, i) => `st-name${i}`),
  ];
  const table = readFileSync('src/ui/skill-faces.ts', 'utf8').match(/const ICON[^{]*\{([^}]*)\}/)![1]!;
  plain.push(...[...table.matchAll(/: '([\w-]+)'/g)].map((m) => m[1]!));

  it('みな 1 枚の絵にある（無い名は何も描かない枠になり、盤の印が消える）', () => {
    const have = bake(1).a.frames;
    expect(plain.length).toBeGreaterThan(60);
    for (const n of plain) expect(have.has(n), n).toBe(true);
    for (const [size, u] of UNITS) expect(have.has(`u${size}${u}`)).toBe(true);
    const used = new Set(all(/unitOf\((NUM_\w+), '\w+'\)/g));
    expect([...used].sort()).toEqual(['NUM_L', 'NUM_M']); // 焼いておく単位は UNITS（大きさ・中の数の後だけ）
  });
  it('誰も引かない枠は焼かない', () => {
    const want = new Set(plain);
    const idle = [...bake(1).a.frames.keys()].filter((n) => !want.has(n) && !/^(w|c)-/.test(n) && !/^[nu]\d/.test(n));
    expect(idle).toEqual([]);
  });
});

describe('言語を替えた時', () => {
  it('焼いた絵は「まだ無い」に戻り、同じ列の仕事でその言語の字に焼き直す（出撃の始めに 1 回で焼かない）', () => {
    const m = art;
    // 絵の棚の偽物: 置いた・外した を数える
    let shelf: unknown = null;
    const log: string[] = [];
    const textures = { exists: () => shelf !== null, get: () => ({ getSourceImage: () => shelf }), addCanvas: (_: string, c: unknown) => { shelf = c; log.push('置く'); }, remove: () => { shelf = null; log.push('外す'); } };
    const game = { textures };
    const drain = (): number => { let n = 0; for (const _ of m.hudArtWork(game)) n += _ === undefined ? 1 : 0; return n; };
    drain();
    expect(m.hasHudArt(game)).toBe(true);
    const ja = m.ensureHudAtlas(game);
    expect(log).toEqual(['置く']); // GPU へ送るのは裏の列で 1 回だけ。出撃の時は枠の表を返すだけ
    setLang('en');
    expect(m.hasHudArt(game)).toBe(false);
    drain();
    expect(m.hasHudArt(game)).toBe(true);
    const en = m.ensureHudAtlas(game);
    expect(log).toEqual(['置く', '外す', '置く']);
    expect(en).not.toBe(ja);
    expect(en.frames.get('c-seen')!.w).not.toBe(ja.frames.get('c-seen')!.w);
    // 替えた所（選択画面）がすぐ列を動かし直し、列は無くなった束を作り終えるまで続く
    expect(readFileSync('src/scenes/title-scene.ts', 'utf8')).toMatch(/chooseLang\(next\); startFxArt\(this\.game\);/);
    const q = readFileSync('src/assets/fx-art-queue.ts', 'utf8');
    expect(q).toMatch(/function\* everything\(game: Phaser\.Game\): Generator<void> \{\s+yield\* hudArtWork\(game\);/);
    expect(q).toContain("doneFor === game && missing(game) === undefined");
  });
});
