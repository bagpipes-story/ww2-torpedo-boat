// 戦闘の絵の重さの段（systems/gfx-level。v0.13.16）: 本当の 1 コマの間が遅いまま続いた時だけ、わけを確かめて 1 段ずつ下げる・下げて速くなった段はその回の間は戻さない・始まりの数秒と命中スローと裏へ回った間は数えない・
// 絵のせいでない遅さ（低電力の 30 コマ。戦闘の前からでも途中からでも・下げても速くならない）では下げたままにしない・絵が行ったり来たりしない（1 つの戦闘で試すのは 1 回）・替わる時は溶け合う・?debug&gfx で決めた段は動かない。絵だけ＝世界と乱数に触らない。
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GFX_FADE_S, GFX_SETTLE_S, GFX_SHARES, GFX_SLOW_S, GFX_TRY_S, GFX_WARM_S } from '../src/config/ship-light-config';
import { GfxLevel } from '../src/systems/gfx-level';

const T60 = 1000 / 60;
const T30 = 1000 / 30;
/**
 * 端末: tick＝画面の刻み ms・work＝段ごとの 1 コマの仕事 ms。queue＝描き残しを 1 コマ溜められる（重いと間が 16.7 と 33.3 で揃わない。平均は仕事の ms）。溜められない端末は、仕事が 1 コマを少しでも超えるとぴったり 33.3 ms で並ぶ。
 * blind＝仕事を測れない
 */
interface Phone { readonly tick: number; readonly work: readonly [number, number, number]; readonly queue?: boolean; readonly blind?: boolean; /** 戦闘の忙しさ: 始めの秒 → 後の倍（仕事の全部に掛ける） */ readonly busier?: readonly [atS: number, mul: number] }
/** s 秒遊ぶ。戻りは段が替わった記録（始めの段から） */
function play(q: GfxLevel, p: Phone, s: number, hold = false): number[] {
  const log = [q.level];
  let done = 0;
  let last = 0;
  for (let i = 0; last < s * 1000; i++) {
    const w = p.work[q.level]! * (p.busier && last > p.busier[0] * 1000 ? p.busier[1] : 1) + (i % 3) * 0.2 - 0.2;
    done = Math.max(done, p.queue ? done : last) + w;
    let next = Math.ceil((p.queue ? done : last + w) / p.tick - 1e-6) * p.tick;
    if (next <= last) next = last + p.tick;
    const dt = next - last + (i % 40 === 7 ? 1 : 0); // Safari の時計の丸め
    last = next;
    if (done < last - p.tick) done = last - p.tick;
    if (q.asks && !p.blind) q.work(w);
    q.frame(dt, hold);
    if (q.level !== log[log.length - 1]) log.push(q.level);
  }
  return log;
}
const menu = (q: GfxLevel, ms: number, s: number): void => { for (let t = 0; t < s * 1000; t += ms) q.rest(ms); };
function battle(idleMs = T60): GfxLevel {
  const q = new GfxLevel();
  menu(q, idleMs, 6);
  q.setBattle(true);
  return q;
}
const next = (q: GfxLevel, ms = T60): void => {
  q.setBattle(false);
  menu(q, ms, 6);
  q.setBattle(true);
};
const FAST: Phone = { tick: T60, work: [9, 6, 5], queue: true };
const HEAVY: Phone = { tick: T60, work: [31, 17, 12], queue: true };

describe('絵の重さの段', () => {
  it('ふつうの速さなら、長い戦闘でも 0 のまま（画素も減らさない・仕事を測りもしない）', () => {
    const q = battle();
    expect(play(q, FAST, 120)).toEqual([0]);
    expect([q.detail, q.plain, q.flat, q.share, q.asks]).toEqual([1, 0, false, 1, false]);
  });
  it('重い端末（間が揃わない 25〜45 ms）は 1 段下げ、足りなければもう 1 段。下げて速くなったら、その回の間は戻さない', () => {
    const q = battle();
    expect(play(q, HEAVY, GFX_WARM_S + GFX_SLOW_S - 0.2)).toEqual([0]); // 始まりの数秒と、遅いまま続いた秒の両方が要る
    expect(play(q, HEAVY, 60)).toEqual([0, 1]);
    expect([q.share, q.detail, q.plain]).toEqual([GFX_SHARES[1], 0, 0]);
    expect(play(q, { ...HEAVY, work: [60, 34, 20] }, 60)).toEqual([1, 2]);
    expect(q.flat).toBe(true);
    expect(play(q, FAST, 60)).toEqual([2]);
    q.setBattle(false);
    expect(q.share).toBe(1); // 戦闘でない画面の字はくっきり
    q.setBattle(true);
    expect(play(q, HEAVY, 30)).toEqual([2]); // 次の戦闘でも同じ段（保存はしない）
    const w = battle();
    expect(play(w, { tick: T60, work: [80, 47, 40], queue: true }, 90)).toEqual([0, 1, 2]); // まだ遅いが、下げた分は速くなった
  });
  it('試している途中で戦闘を出たら、次の戦闘は元の段の絵で始まる（溶け合いの途中を持ち越さない）', () => {
    const q = battle();
    play(q, { tick: T60, work: [60, 45, 30], queue: true }, 60);
    expect(q.level).toBe(2);
    const w = battle();
    for (let t = 0; t < 60 && w.level < 1; t += 0.5) play(w, { tick: T60, work: [60, 45, 30], queue: true }, 0.5);
    expect(w.level).toBe(1);
    next(w);
    expect([w.level, w.detail, w.plain, w.flat]).toEqual([0, 1, 0, false]);
  });
  it('重い端末がぴったり 33.3 ms で並んでも（1 コマの間は画面の刻みに丸まる）、低電力モードと間違えずに下げる', () => {
    expect(play(battle(), { tick: T60, work: [22, 13, 9] }, 60)).toEqual([0, 1]);
    expect(play(battle(), { tick: T60, work: [32, 19, 13] }, 60)).toEqual([0, 1, 2]);
  });
  it('試している間に戦闘が忙しくなっても、重い端末を元の絵へ戻したままにしない（下げる前との比べだけで決めない）', () => {
    const q = battle();
    expect(play(q, { tick: T60, work: [48, 38, 34], queue: true, busier: [7, 1.45] }, 90)).toEqual([0, 1, 2]);
    for (let at = 5; at < 13; at += 0.5) for (const work of [[25, 21, 18], [28, 24, 21], [33, 25, 23]] as const) for (const queue of [true, false]) {
      const w = battle();
      const log = play(w, { tick: T60, work, queue, busier: [at, 1.6] }, 120);
      expect(log.length, `${at} ${work} ${queue}: ${log}`).toBeLessThanOrEqual(6); // 0 → 1 → 2 → 0 → 1 → 2 まで
      expect(log.filter((v, i) => i > 0 && v < log[i - 1]!).length).toBeLessThanOrEqual(1); // 戻すのは 1 回
      expect(w.level, `${at} ${work} ${queue}: ${log}`).toBeGreaterThan(0);
    }
  });
  it('戦闘の途中で低電力モードに入れても、絵は一度も替わらない（仕事は 1/60 秒に収まっている）。切ればまた、重い時に下げられる', () => {
    const q = battle();
    play(q, FAST, 20);
    expect(play(q, { ...FAST, tick: T30 }, 180)).toEqual([0]);
    expect([q.detail, q.share]).toEqual([1, 1]);
    next(q, T30);
    expect(play(q, { ...FAST, tick: T30 }, 60)).toEqual([0]);
    play(q, FAST, 10);
    expect(play(q, HEAVY, 30)).toEqual([0, 1]);
  });
  it('低電力モードで端末の時計も落ちて仕事が長く見える時: 試すのは 1 回だけで元の絵へ戻し、その後も次の戦闘でも試さない', () => {
    for (const work of [[18, 12, 9], [26, 24, 22], [30, 19, 16]] as const) {
      const q = battle();
      play(q, FAST, 20);
      const log = play(q, { tick: T30, work }, 180);
      expect(log[log.length - 1], `${work}`).toBe(0);
      expect(log.length, `${work}`).toBeLessThanOrEqual(4); // 0 → 1 (→ 2) → 0
      expect([q.detail, q.plain, q.share]).toEqual([1, 0, 1]);
      next(q, T30);
      expect(play(q, { tick: T30, work }, 120)).toEqual([0]);
    }
  });
  it('試している間は短い（下げた後 1 段につき、落ち着く秒＋遅いと決める秒＋測る 9 コマ）', () => {
    const q = battle();
    play(q, FAST, 5);
    let s = 0;
    while (q.level === 0) { play(q, { tick: T30, work: [18, 12, 9] }, 0.05); s += 0.05; }
    s = 0;
    while (q.level === 1) { play(q, { tick: T30, work: [18, 12, 9] }, 0.05); s += 0.05; }
    expect(q.level).toBe(0);
    expect(s).toBeLessThan(GFX_SETTLE_S + GFX_TRY_S + 1);
  });
  it('戦闘の無い画面でも同じだけ遅い端末（低電力の 30 コマ）では下げない。絵を作っている間のたまの長いコマは、端末の速さと思わない', () => {
    expect(play(battle(T30), { tick: T30, work: [31, 20, 16] }, 60)).toEqual([0]);
    const q = new GfxLevel();
    for (let i = 0; i < 300; i++) q.rest(i % 5 < 2 ? 30 : T60);
    q.setBattle(true);
    expect(play(q, HEAVY, 30)).toEqual([0, 1]);
  });
  it('仕事を測れない端末でも、下げてみて速くなれば残し、ならなければ戻す', () => {
    expect(play(battle(), { ...HEAVY, blind: true }, 60)).toEqual([0, 1]);
    expect(play(battle(), { tick: T30, work: [9, 6, 5], blind: true }, 120)).toEqual([0, 1, 2, 0]);
  });
  it('試している途中で戦闘が終われば、効いたか分からないので元の段から', () => {
    const q = battle();
    while (q.level === 0) play(q, HEAVY, 0.1);
    q.setBattle(false);
    expect(q.level).toBe(0);
  });
  it('一瞬の引っ掛かり・命中スローの間・裏へ回った 1 コマでは下げない', () => {
    const q = battle();
    play(q, FAST, 5);
    for (let i = 0; i < 20; i++) {
      play(q, HEAVY, 0.4);
      play(q, FAST, 1.5);
    }
    expect(q.level).toBe(0);
    expect(play(q, HEAVY, 30, true)).toEqual([0]);
    const w = battle();
    for (let i = 0; i < 20; i++) {
      play(w, HEAVY, 2);
      w.frame(4000); // 裏へ回った（始まりから数え直す）
    }
    expect(w.level).toBe(0);
  });
  it('替わる時は GFX_FADE_S 秒で溶け合う（1 コマで切り替わらない）', () => {
    const q = battle();
    while (q.level === 0) play(q, HEAVY, 0.02);
    expect(q.detail).toBeGreaterThan(0.8);
    play(q, FAST, GFX_FADE_S / 2);
    expect(q.detail).toBeGreaterThan(0);
    expect(q.detail).toBeLessThan(1);
    play(q, FAST, GFX_FADE_S);
    expect(q.detail).toBe(0);
  });
  it('?debug&gfx で決めた段は動かない。艦の光の描画が作れない端末は、段に依らず焼いた 1 枚の絵', () => {
    const q = battle();
    q.force(1);
    play(q, HEAVY, 30);
    expect([q.level, q.detail, q.plain]).toEqual([1, 0, 0]);
    q.force(0);
    play(q, HEAVY, 30);
    expect([q.level, q.detail, q.asks]).toEqual([0, 1, false]);
    q.broken = true;
    expect(q.flat).toBe(true);
  });
  it('段が替わると、船体の光の代わりの絵（star shell の下の Image）が戦闘の途中でも出る・戻れば消える（Phaser の描き方は Image を this に呼ぶ）', async () => {
    const { muteImageWhile } = (await import(/* @vite-ignore */ new URL('../src/systems/quad-layer.ts', import.meta.url).pathname)) as { muteImageWhile: (img: unknown, on: () => boolean) => void };
    const img = { drawn: 0, renderWebGL(this: { drawn: number }): void { this.drawn++; } };
    let lit = true;
    muteImageWhile(img, () => lit);
    const draw = (): number => {
      img.renderWebGL();
      return img.drawn;
    };
    expect(draw()).toBe(0);
    lit = false;
    expect(draw()).toBe(1);
    lit = true;
    expect(draw()).toBe(1);
  });
  it('保存しない・世界の時計と乱数を読まない（本当のコマの間だけ）', () => {
    for (const f of ['src/systems/gfx-level.ts', 'src/systems/gfx-watch.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/localStorage|sessionStorage|Math\.random|SeededRng|core\//);
  });
  it('塗る画素を減らす条件: 枠を狭めたカメラ・描く先を替える物・Phaser の画面の大きさの作り直しがどこにも無い（canvas だけを縮めるので、あると絵がずれる）', () => {
    const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? files(`${d}/${f}`) : [`${d}/${f}`])).filter((f) => f.endsWith('.ts'));
    const code = (f: string): string => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    const bad = files('src').filter((f) => /\bcameras\.add\(|\.setViewport\(|\.renderTexture\(|addDynamicTexture|\.setMask\(|createBitmapMask|createGeometryMask|RenderTarget|\bscale\.(resize|setGameSize)\(|\.snapshot\w*\(/.test(code(f)));
    expect(bad).toEqual([]);
  });
});
