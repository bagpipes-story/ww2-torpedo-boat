// ストアの背景と強化の印の絵（v0.13.7・v0.13.8。assets/store-pier-paint・store-port-paint・store-upgrade-paint）を、書き留める Canvas（tests/store-art-kit）で: 数がみなふつうの数・同じ種はいつも同じ絵・
// 仕事の数が名乗った数と同じ・乾ドックと水の渠が置き方（config/store-port-config）と同じ所・効きの種類ごとに違う印・外の幅でもはみ出した所に描かない。
import { describe, expect, it } from 'vitest';
import { portBarRect, portDockRect, portEmblem, portGeo, PORT_DOCKS, portRowY } from '../src/config/store-port-config';
import { gearGeo } from '../src/config/store-stage-config';
import { RAID_ALLY_EFFECT_KINDS } from '../src/core/raid-allies';
import { ART, ArtScene, logCtx, PIER, PORT, UPGRADE, type LogCtx } from './store-art-kit';

const { StoreArtQueue, storeKey } = ART;
const { PIER_JOBS, PIER_SMALL, pierPiece, pierSmallPieces, pierSteps, scrimPiece } = PIER;
const { PORT_JOBS, paintWet, portPiece, portSteps, portWetRect, wetPiece } = PORT;
const { ensureUpgrade, paintUpgrade, UPGRADE_ART_W } = UPGRADE;
const WS = [1280, 1344, 1480, 1560, 1584];
type Steps = (ctx: LogCtx, W: number) => readonly (() => void)[];
const paint = (steps: Steps, W: number): LogCtx => {
  const ctx = logCtx();
  for (const job of steps(ctx, W)) job();
  return ctx;
};

describe('背景 2 枚', () => {
  for (const [name, steps, jobs] of [['桟橋', pierSteps, PIER_JOBS], ['母港', portSteps, PORT_JOBS]] as const) {
    it(`${name}: 仕事の数は名乗った数・どの幅でも数がふつう・同じ種は同じ絵`, () => {
      for (const W of WS) {
        expect(steps(logCtx(), W).length).toBe(jobs);
        const a = paint(steps, W);
        expect(a.bad, String(W)).toEqual([]);
        expect(a.calls.length).toBeGreaterThan(3000);
        expect(paint(steps, W).calls).toEqual(a.calls);
      }
    });
  }

  it('列で 1 コマに 1 つ描き、1 枚ずつできる（桟橋・母港・小さい物・暗がり・水の渠）', () => {
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    let shown = 0;
    const all = [pierPiece(s, 1560), ...pierSmallPieces(s), scrimPiece(s, 'gear', 1560, 649), portPiece(s, 1560), wetPiece(s, 1560, 2)];
    q.want(all, () => shown++);
    expect(q.left).toBe(PIER_JOBS + 1 + 1 + 1 + PORT_JOBS + 1 + 1); // 大きい 2 枚は上げるコマが 1 つずつ多い
    s.frame(q.left);
    expect(shown).toBe(1);
    expect(s.keys().sort()).toEqual([storeKey('pier'), storeKey('port'), storeKey('scrim-gear'), storeKey('wet-2'), ...Object.keys(PIER_SMALL).map(storeKey)].sort());
    for (const t of s.map.values()) expect(t.context.bad, t.key).toEqual([]);
    expect([s.map.get(storeKey('pier'))!.width, s.map.get(storeKey('pier'))!.height]).toEqual([1560, 720]); // node では細かさ 1
    // もう全部ある = 仕事なし
    expect([pierPiece(s, 1560), ...pierSmallPieces(s), portPiece(s, 1560)].flatMap((p) => p.jobs)).toEqual([]);
  });
});

describe('母港の置き方', () => {
  it('4 つの乾ドックの渠は置き方の所にあり、行の中に収まる。水の渠はその内側ちょうど', () => {
    for (const W of WS) {
      const g = portGeo(W);
      const pits = paint(portSteps, W).rects.filter((r) => r[4] === 'rgba(57,67,77,1)'); // 渠の一番上の段
      expect(pits.length).toBe(PORT_DOCKS);
      pits.forEach(([x, y, w, h], i) => {
        const wet = portWetRect(W, i);
        const row = portDockRect(i, W);
        expect([x, y, h]).toEqual([wet.x, wet.y, wet.h]);
        expect(w).toBe(wet.w);
        expect(wet.x).toBe(g.basinX);
        expect(wet.w).toBeGreaterThan(222 * g.k + 24); // 一番長い艦（戦艦 222 m）と艦首の前の 12 px
        expect(wet.y - row.y).toBe(row.y + row.h - wet.y - wet.h);
        expect(wet.x + wet.w).toBeLessThanOrEqual(g.textX);
      });
    }
  });

  it('桟橋の背骨は隊の間の真ん中で、渡り板は隊の行の間（艇に重ならない）', () => {
    for (const W of WS) {
      const g = portGeo(W);
      const brows = paint(portSteps, W).rects.filter((r) => r[2] === 74 && r[3] === 5);
      expect(brows.length).toBe(10);
      for (const [x, y, w] of brows) {
        expect([x + w, x]).toContain(x < g.spineX ? g.spineX - 7 : g.spineX + 7);
        expect(x).toBeGreaterThan(g.px0);
        expect(x + w).toBeLessThan(g.dx);
        for (let i = 0; i < 4; i++) expect(y + 5 <= portRowY(i) || y >= portRowY(i) + g.rowH - 5).toBe(true);
      }
    }
  });

  it('水の渠は 4 つとも違う波（同じ絵の繰り返しに見えない）', () => {
    const seen = new Set<string>();
    for (let i = 0; i < PORT_DOCKS; i++) {
      const ctx = logCtx();
      paintWet(ctx, 400, 68, i);
      expect(ctx.bad).toEqual([]);
      seen.add(ctx.calls.join('|'));
    }
    expect(seen.size).toBe(PORT_DOCKS);
  });
});

describe('桟橋の置き方', () => {
  it('軌道は絵の左端から画面の右まで。艇の影は艇の喫水線の幅', () => {
    for (const W of WS) {
      const g = gearGeo(W);
      const ctx = paint(pierSteps, W);
      const rail = ctx.rects.filter((r) => r[1] === g.beamY && r[3] === 1.2);
      expect(rail).toEqual([[g.beamX, g.beamY, W - g.beamX, 1.2, 'rgba(159,188,216,0.34)']]);
      const r2 = (v: number): number => Math.round(v * 100) / 100;
      expect(ctx.calls).toContain(`moveTo ${r2(g.boatX + 6 * g.boatK)},${g.boatY - 3}`);
      expect(ctx.calls).toContain(`lineTo ${r2(g.boatX + 736 * g.boatK)},${g.boatY - 3}`);
    }
  });
});

describe('強化の印', () => {
  it('効きの種類 26（v0.13.9 の追加装備 15 と v0.14.0 の魚雷艇の 5 を足した）にどれも違う絵があり、数がみなふつうの数・同じ絵はいつも同じ・1 枚が 1 コマの 1 つの仕事', () => {
    const seen = new Set<string>();
    for (const kind of RAID_ALLY_EFFECT_KINDS) {
      const ctx = logCtx();
      paintUpgrade(ctx, kind);
      expect(ctx.bad, kind).toEqual([]);
      expect(ctx.calls.length, kind).toBeGreaterThan(50);
      const again = logCtx();
      paintUpgrade(again, kind);
      expect(again.calls, kind).toEqual(ctx.calls);
      seen.add(ctx.calls.join('|'));
    }
    expect([seen.size, RAID_ALLY_EFFECT_KINDS.length]).toEqual([26, 26]);
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    for (const kind of RAID_ALLY_EFFECT_KINDS) q.want(ensureUpgrade(s, kind), () => undefined);
    expect(q.left).toBe(26);
    s.frame(26);
    expect(s.keys('tex-store-up-').length).toBe(26);
    expect(s.map.get(storeKey('up-ally_gun_rate'))!.width).toBe(UPGRADE_ART_W);
    for (let W = 1280; W <= 1584; W += 8) for (let n = 1; n <= 5; n++) expect(portEmblem(portBarRect(0, W).w, n, W).w, `${W} ${n}`).toBeLessThanOrEqual(UPGRADE_ART_W); // 引き伸ばさない
  });
});
