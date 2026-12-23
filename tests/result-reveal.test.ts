// Result の現れ方（v0.13.6。core/result-reveal・core/result-scene-kind・assets/result-*）: 時計の計画・数え上げ・鐘との合わせ・押しの受け付け、終わり方ごとの場面、絵の描く命令。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paintResultGlow, resultBaseSteps } from '../src/assets/result-art';
import { paintSea, seaSteps } from '../src/assets/poster-scene';
import { playableMissionIds } from '../src/config/campaign-data';
import { gameData } from '../src/config/game-data';
import { RESULT_DAY_MISSIONS, resultBoatKind } from '../src/config/result-scene-config';
import { SFX_RESULT_BELL } from '../src/config/sfx-config';
import { POSTER_PALETTES, POSTERS } from '../src/config/title-poster-config';
import type { PosterCtx } from '../src/config/title-poster-types';
import { RESULT_BUTTON_FADE, easeOutBack, easeOutCubic, easeOutQuart, easeSine, revealPlan, revealSum, seg, type RevealIn } from '../src/core/result-reveal';
import { resultSceneKind, type ResultSceneKind } from '../src/core/result-scene-kind';
import { REASON_LABEL } from '../src/ui/result-heading';

const src = (f: string): string => readFileSync(`src/${f}`, 'utf8');
const code = (f: string): string => src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const GAP = SFX_RESULT_BELL.gapS * 1000;
const IN = (o: Partial<RevealIn>): RevealIn => ({ achieved: true, returned: true, values: [630, 300, 240, 0, 58, 100], reward: false, bellGapMs: GAP, ...o });

describe('時計の計画（core/result-reveal）', () => {
  it('帰投は鐘の 2 打に半分ずつ（間は config/sfx-config から）・それ以外は 1 語がゆっくり。順は 語 → 線 → 理由 → 条件と杯 → 帯 → 升 → 合計 → ストア → ご褒美 → 終わり', () => {
    const win = revealPlan(IN({}));
    expect(win.word).toEqual([0, GAP]);
    const lost = revealPlan(IN({ achieved: false, returned: false }));
    expect(lost.word).toEqual([0, 0]);
    expect(lost.wordMs).toBeGreaterThan(win.wordMs);
    for (const achieved of [true, false]) for (const returned of [true, false]) for (const reward of [true, false]) for (const values of [[0, 0, 0, 0, 0], [630, 300, 240, 0, 58, 100], [1, 0, 0, 0, 0, 0]]) {
      const p = revealPlan(IN({ achieved, returned, reward, values }));
      const order = [p.word[1], p.rule, p.reason, p.block, p.strip, p.cells[0]!, ...p.cells.slice(1), p.total, p.store, p.reward, p.done];
      for (let i = 1; i < order.length; i++) expect(order[i]!, `${i}`).toBeGreaterThan(order[i - 1]! - (i === 1 ? 1e-9 : 0));
      expect(p.done).toBeLessThanOrEqual(2900);
      expect(p.curtain).toBeLessThanOrEqual(1200);
      expect(p.reason).toBeLessThanOrEqual(800); // 1 秒の内に成否と理由
    }
    expect(code('scenes/result-scene.ts')).toContain('SFX_RESULT_BELL.gapS * 1000');
  });
  it('合計は升が出るたびにその升の分だけ増え、終わりで和になる。0 の升では変わらない（setText は 0 でない升の数だけ）', () => {
    for (const values of [[630, 300, 240, 0, 58, 100], [0, 0, 0, 0, 0], [0, 0, 90, 0, 0]]) {
      const p = revealPlan(IN({ values }));
      const sum = values.reduce((a, b) => a + b, 0);
      expect([revealSum(p, values, 0), revealSum(p, values, p.done), revealSum(p, values, Infinity)]).toEqual([0, sum, sum]);
      const seen = new Set<number>();
      let last = 0;
      for (let t = 0; t <= p.done; t += 4) { const s = revealSum(p, values, t); expect(s).toBeGreaterThanOrEqual(last); last = s; seen.add(s); }
      expect(seen.size).toBe(1 + values.filter((v) => v > 0).length);
    }
  });
  it('進みと曲線は 0〜1 で始まり終わる（∞ でも 1）', () => {
    expect([seg(-1, 0, 10), seg(5, 0, 10), seg(10, 0, 10), seg(Infinity, 700, 240)]).toEqual([0, 0.5, 1, 1]);
    for (const f of [easeSine, easeOutCubic, easeOutQuart, easeOutBack]) { expect(f(0)).toBeCloseTo(0, 9); expect(f(1)).toBeCloseTo(1, 9); expect(f(7)).toBeCloseTo(1, 9); expect(f(-3)).toBeCloseTo(0, 9); }
    expect(easeOutBack(0.7)).toBeGreaterThan(1);
  });
  it('押し: 0.7 秒まで受け付けず、ボタンはちょうどその時に現れ終わる。その後はどこを押しても残りを飛ばす。ボタンは現れる途中でもすぐ効く', () => {
    expect(src('config/ui-config.ts')).toContain('export const RESULT_INPUT_DELAY_MS = 700;'); // ui-config は DOM を読むので字で
    expect(RESULT_BUTTON_FADE.t0 + RESULT_BUTTON_FADE.ms).toBe(700);
    const s = code('scenes/result-scene.ts');
    expect(s).toContain('if (this.view && this.view.time >= RESULT_INPUT_DELAY_MS) this.finishReveal();');
    expect(s.match(/RESULT_INPUT_DELAY_MS\)\)?;/g)?.length).toBe(3); // 3 つのボタン
    expect(code('ui/result-view.ts')).not.toContain('tweens');
  });
});

describe('場面（core/result-scene-kind）', () => {
  it('達成は帰る艇・帰ったが未達は色の無い朝・漂流と座礁と荒波はその場面・ほかの沈没は沈む艇', () => {
    const reasons = Object.keys(REASON_LABEL) as (keyof typeof REASON_LABEL)[];
    expect(reasons).toHaveLength(14);
    for (const r of reasons) {
      expect(resultSceneKind(true, true, r)).toBe('home');
      expect(resultSceneKind(false, true, r)).toBe('cold');
      expect(resultSceneKind(false, false, r)).toBe(r === 'adrift' ? 'adrift' : r === 'grounded' ? 'grounded' : r === 'storm' ? 'storm' : 'sunk');
    }
  });
});

/** 呼ばれた描く命令を並べる偽の Canvas（数が有限かも見る。tests/title-posters と同じ形で、色の代入も写す） */
function fakeCtx(log: string[]): PosterCtx {
  const grad = { addColorStop: (t: number, c: string): void => { if (!(t >= 0 && t <= 1) || /NaN|undefined|Infinity/.test(c)) throw new Error(`色の止め ${t} ${c}`); } };
  const props: Record<string, unknown> = {};
  return new Proxy({}, {
    get: (_t, k: string) => {
      if (k in props) return props[k];
      return (...a: unknown[]): unknown => {
        for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${k} に数でない値`);
        log.push(`${k}(${a.map((v) => (typeof v === 'number' ? v.toFixed(3) : typeof v)).join(',')})`);
        return k.startsWith('create') ? grad : undefined;
      };
    },
    set: (_t, k: string, v: unknown) => {
      if (typeof v === 'string' && /NaN|undefined/.test(v)) throw new Error(`${k} = ${v}`);
      log.push(`${k}=${typeof v === 'string' || typeof v === 'number' ? v : typeof v}`);
      props[k] = v;
      return true;
    },
  }) as unknown as PosterCtx;
}

describe('終わり方の一枚絵（assets/result-*）', () => {
  const IDS = [...playableMissionIds(gameData, 'us_pt'), ...playableMissionIds(gameData, 'jp_hard')];
  const KINDS: ResultSceneKind[] = ['home', 'cold', 'sunk', 'storm', 'adrift', 'grounded'];
  it('13 任務 × 6 つの場面: 描く命令に壊れた数が無く、2 回描いても同じ（種から）。艇は自艇の側の形', () => {
    for (const id of IDS) for (const kind of KINDS) {
      const o = { afterDawn: kind !== 'cold', escort: id === 'us_01' && kind === 'home' };
      const run = (): string[] => {
        const log: string[] = [];
        const c = fakeCtx(log);
        for (const f of resultBaseSteps(c, id, kind, o)) f();
        paintResultGlow(c, id, kind, o);
        return log;
      };
      const a = run();
      expect(a.length, `${id} ${kind}`).toBeGreaterThan(3000);
      if (id === 'us_01' || id === 'jp_03') expect(run()).toEqual(a);
      expect(resultBoatKind(id)).toBe(id === 'us_07' ? 'higgins' : id.startsWith('us') ? 'pt' : 'jp_mtb');
    }
  });
  it('昼の任務の表は任務の一枚絵の色（day）と同じ', () => {
    expect(IDS.filter((id) => POSTER_PALETTES[POSTERS[id]!.palette]!.day === true).sort()).toEqual([...RESULT_DAY_MISSIONS].sort());
  });
  it('海を分けて描いても 1 回で描いた物と命令がすべて同じ', () => {
    const spec = POSTERS['us_02']!;
    const pal = POSTER_PALETTES[spec.palette]!;
    const [a, b]: string[][] = [[], []];
    paintSea(fakeCtx(a!), spec, pal);
    const steps = seaSteps(fakeCtx(b!), spec, pal, [0.28, 0.6]);
    expect(steps).toHaveLength(3);
    for (const f of steps) { const n = b!.length; f(); expect(b!.length).toBeGreaterThan(n + 500); }
    expect(b).toEqual(a);
  });
  it('旭日の意匠に見せない（日輪も光の筋も描かない注を残す）・乗員を沈む艇に描かない・Phaser もゲームの乱数も読まない', () => {
    expect(src('assets/result-art.ts')).toContain('放射の筋は描かない');
    expect(code('assets/result-art.ts')).toContain('empty: true');
    for (const f of ['assets/result-art.ts', 'assets/result-wreck.ts', 'config/result-scene-config.ts', 'config/result-layout-config.ts', 'core/result-reveal.ts', 'core/result-scene-kind.ts', 'ui/result-doc.ts', 'ui/result-layout.ts', 'ui/result-log-layout.ts', 'ui/result-wrap.ts', 'ui/result-view-data.ts']) {
      expect(code(f), f).not.toMatch(/Math\.random|Date\.now|from 'phaser'/);
    }
  });
});

describe('構造（§7）', () => {
  it('毎フレームの apply・update は確保も描き直しもしない（α・位置・倍率と、合計が変わった時の setText だけ）', () => {
    const body = (f: string, name: string): string => { const s = code(f); const i = s.search(new RegExp(`\\n  (?:private |override )?${name}\\(`)) + 1; return s.slice(i, s.indexOf('\n  }\n', i)); };
    for (const [f, name] of [['ui/result-front.ts', 'apply'], ['ui/result-strip.ts', 'apply'], ['ui/result-view.ts', 'update'], ['ui/result-hero.ts', 'update'], ['scenes/result-scene.ts', 'showButtons']] as const) {
      const s = body(f, name);
      expect(s.length, f).toBeGreaterThan(60);
      expect(s, f).not.toMatch(/\.map\(|\.filter\(|\.clear\(|=> |new (?!Ph)|\{ \.\.\./);
    }
    expect(code('ui/result-strip.ts').match(/setText\(/g)?.length).toBe(1);
    expect(code('ui/result-front.ts')).not.toContain('setText(');
  });
  it('戦闘記録は create で作らない。出る時に大きい絵を消す', () => {
    expect(code('ui/result-view.ts')).toContain('} else if (this.log === null) this.buildLog();');
    expect(code('ui/result-hero.ts')).toContain('dropHeroTextures(scene, [])');
  });
  it('新しい file は 300 行以内', () => {
    for (const f of ['scenes/result-scene.ts', 'ui/result-view.ts', 'ui/result-front.ts', 'ui/result-strip.ts', 'ui/result-log.ts', 'ui/result-kit.ts', 'ui/result-view-data.ts', 'ui/result-hero.ts', 'assets/result-art.ts', 'assets/result-wreck.ts', 'assets/result-icons.ts']) expect(src(f).split('\n').length, f).toBeLessThanOrEqual(301);
  });
});
