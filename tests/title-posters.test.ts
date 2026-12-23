// 任務の一枚絵（v0.13.3。config/title-poster-config・assets/poster-*）: 13 任務の全部にあり、任務の中身（昼と夜・月・出る艦）と食い違わず、描く値が壊れていない（NaN なし）・いつも同じ絵。
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paintPosterBase, paintPosterGlow, paintPosterThumb, posterOf } from '../src/assets/poster-paint';
import { POSTER_H, POSTER_W } from '../src/assets/poster-scene';
import { gameData } from '../src/config/game-data';
import { playableMissionIds } from '../src/config/campaign-data';
import { POSTER_PALETTES, POSTER_THUMB, POSTERS } from '../src/config/title-poster-config';
import type { PosterCtx } from '../src/config/title-poster-types';

const IDS = [...playableMissionIds(gameData, 'us_pt'), ...playableMissionIds(gameData, 'jp_hard')];
const mission = (id: string): Record<string, unknown> => (gameData.missionsSeed.missions as Record<string, unknown>[]).find((m) => m['id'] === id)!;

/** 呼ばれた描く命令を並べる偽の Canvas（数が有限かも見る） */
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
      props[k] = v;
      return true;
    },
  }) as unknown as PosterCtx;
}

describe('任務の一枚絵', () => {
  it('遊べる 13 任務の全部にあり、余りは無い。色の組もみな使う物だけ引ける', () => {
    expect(IDS).toHaveLength(13);
    expect(Object.keys(POSTERS).sort()).toEqual([...IDS].sort());
    for (const id of IDS) expect(POSTER_PALETTES[posterOf(id).spec.palette], id).toBeDefined();
    expect(() => posterOf('us_99')).toThrow();
  });
  it('昼の任務（us_07・jp_03）は昼の色、月は半月の任務（data の moon が half）だけに描く', () => {
    for (const id of IDS) {
      const { spec, pal } = posterOf(id);
      expect(pal.day === true, id).toBe(mission(id)['moon'] === 'day');
      expect(spec.moon !== undefined, id).toBe(mission(id)['moon'] === 'half');
    }
  });
  it('手前は自艇の側の艇（米は PT・us_07 は Higgins・日本は日本の魚雷艇）。戦艦と重巡はスリガオだけ', () => {
    for (const id of IDS) {
      const s = POSTERS[id]!;
      const own = id === 'us_07' ? 'higgins' : id.startsWith('us') ? 'pt' : 'jp_mtb';
      expect(s.boats.length, id).toBeGreaterThan(0);
      for (const b of s.boats) expect(b.kind, id).toBe(own);
      const kinds = s.ships.map((k) => k.kind);
      expect(kinds.includes('bb_fuso') || kinds.includes('ca_mogami'), id).toBe(id === 'us_05');
      if (id.startsWith('us') && id !== 'us_07') expect(kinds, id).not.toContain('dd_us');
    }
  });
  it('見せたい物は札に切り出す四角と画面の内（どの論理幅でも切れない 152〜1,432 の内に自艇の中心）・探照灯は 2 本まで・種は任務ごとに違う', () => {
    for (const id of IDS) {
      const s = POSTERS[id]!;
      expect(s.beams.length, id).toBeLessThanOrEqual(2);
      const b = s.boats[s.boats.length - 1]!;
      expect(b.x - b.len / 2, id).toBeGreaterThanOrEqual(700);
      expect(b.x + b.len / 2, id).toBeLessThanOrEqual(1500);
      expect(b.y, id).toBeLessThanOrEqual(464); // 切り替えの段（y 480）にかからない
      for (const k of [...s.ships, ...s.boats]) expect(k.y >= s.horizon, `${id} ${k.kind} は水平線より手前`).toBe(true);
    }
    expect(new Set(IDS.map((id) => POSTERS[id]!.seed)).size).toBe(13);
    expect(POSTER_THUMB.x + POSTER_THUMB.w <= POSTER_W && POSTER_THUMB.y + POSTER_THUMB.h <= POSTER_H).toBe(true);
  });
  it('描く命令に壊れた数が無く、2 回描いても同じ（種から）', () => {
    for (const id of IDS) {
      const run = (): string[] => {
        const log: string[] = [];
        const c = fakeCtx(log);
        paintPosterBase(c, id);
        paintPosterGlow(c, id);
        paintPosterThumb(c, id, 320, 198);
        return log;
      };
      const a = run();
      expect(a.length, id).toBeGreaterThan(3000);
      expect(run()).toEqual(a);
    }
  });
  it('絵の側は Phaser もゲームの乱数も読まない（Math.random・Date なし）', () => {
    for (const f of readdirSync('src/assets').filter((x) => x.startsWith('poster-'))) {
      const s = readFileSync(`src/assets/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
      expect(s, f).not.toMatch(/Math\.random|Date\.|gunRng|SeededRng/);
      if (f !== 'poster-art.ts') expect(s, f).not.toMatch(/from 'phaser'/);
      expect(s.split('\n').length, f).toBeLessThanOrEqual(300);
    }
  });
});
