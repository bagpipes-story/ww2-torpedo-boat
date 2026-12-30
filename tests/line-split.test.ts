// 知らせの切れ端（ui/line-split。v0.13.20）: 切り方・つなぎ方・2 段・曲がれの向き。本物の行の全部は tests/line-corpus
import { describe, expect, it } from 'vitest';
import { actRank, cutNote, joinPieces, linePieces, lineShape, textEm, turnDegOf, twoRows, wantsOpposite, wantsTurn } from '../src/ui/line-split';
import { createDeskOut, deskOf } from '../src/ui/line-desk';
import { MISSION_ENGINE_FINAL, MISSION_ESCORT_LAG, MISSION_PATROL_PASS, MISSION_PT_PASS, MISSION_STORM, MISSION_STRIKE } from '../src/ui/mission-mode';

const plate = (mode: number, text: string, danger = true, ink = 2): [string, string, string, boolean] => {
  const o = createDeskOut();
  deskOf({ mode, ink, danger, text }, o);
  return [o.act, o.why, o.line, o.red];
};

describe('切れ端', () => {
  it('「 ・ 」「 — 」と「！」で切り、「！」の後は空きだけでつなぐ', () => {
    expect(linePieces('爆弾投下！ 旋回と逆へ転舵！ ・ 沿岸砲！')).toEqual(['爆弾投下！', '旋回と逆へ転舵！', '沿岸砲！']);
    expect(joinPieces(['爆弾投下！', '沿岸砲の射界', '浅瀬 150 m 減速'])).toBe('爆弾投下！ 沿岸砲の射界 ・ 浅瀬 150 m 減速');
    expect(joinPieces(['Bomb away!', 'Shoal 150 m, slow'])).toBe('Bomb away! Shoal 150 m, slow');
    expect(linePieces('僚艇 沈没 — 要人を失った')).toEqual(['僚艇 沈没', '要人を失った']);
  });
  it('後ろの（注）は 1 つの切れ端になり、括弧を残さない', () => {
    expect(cutNote('巡航以下に落とせ（このままだと不調）').join('|')).not.toContain('（');
  });
  it('する事の語', () => {
    for (const s of ['南東へ全速で転舵', 'あと 4 秒で止まれ', '投下で転舵', 'Turn NE at full speed', 'Stop within 4 s']) expect(actRank(s), s).toBe(0);
    for (const s of ['18 kt 以下に減速！', '識別せよ 5', '浅瀬 150 m 減速', 'Slow to 10 kt!', 'Show ID 5']) expect(actRank(s), s).toBe(1);
    for (const s of ['爆撃進路', '1 番機', '艦首がこちらへ', 'Wake seen!']) expect(actRank(s), s).toBe(9);
  });
  it('長い行は幅の近い 2 段に', () => {
    const [a, b] = twoRows('大発が岸へ逃げる ・ 上陸まで 5 秒 ・ 沿岸砲の射界の中 ・ 浅瀬 250 m 減速').split('\n') as [string, string];
    expect(Math.abs(textEm(a) - textEm(b))).toBeLessThan(8);
    expect(lineShape('北に暴風 900 m')).toBe(lineShape('北に暴風 800 m'));
  });
  it('曲がれの向き', () => {
    expect(turnDegOf('南東へ全速で転舵')).toBe(135);
    expect(turnDegOf('Turn NW at full speed')).toBe(315);
    expect(turnDegOf('投下で転舵')).toBeNaN();
    expect([wantsTurn('Turn at the drop'), wantsTurn('そのまま全速で離れろ'), wantsOpposite('旋回と逆へ転舵！')]).toEqual([true, false, true]);
  });
});

describe('板と行（見本）', () => {
  it('まとめ役の決めた見出し', () => {
    expect(plate(MISSION_STRIKE, '爆撃進路 ・ 1 番機 ・ 投下で転舵（旋回中は逆へ）')).toEqual(['投下で転舵', '爆撃進路 ・ 1 番機 ・ 旋回中は逆へ', '', true]);
    expect(plate(MISSION_ENGINE_FINAL, '機関 限界！ 巡航以下に落とせ（このままだと不調）')).toEqual(['巡航以下に落とせ', '機関 限界！ このままだと不調', '', false]);
    expect(plate(MISSION_PT_PASS, '米PT 航過！ 南東へ全速で転舵')).toEqual(['南東へ全速で転舵', '米PT 航過！', '', true]);
    expect(plate(MISSION_ESCORT_LAG, '僚艇が遅れている 650 m ・ 減速して待て ・ 浅瀬 150 m 減速')).toEqual(['浅瀬 150 m 減速', '', '僚艇が遅れている 650 m ・ 減速して待て', false]);
    expect(plate(MISSION_PATROL_PASS, '敵機の捜索 北東 3700 m ・ あと 4 秒で止まれ（止まれば見えない）', false, 0)[0]).toBe('あと 4 秒で止まれ');
    expect(plate(MISSION_PATROL_PASS, '止まったまま待て ・ 敵機 北西 3000 m ・ 止まっていれば見えない', false, 0)[0]).toBe('');
  });
  it('危ない所を過ぎれば（danger でなければ）空襲の行は板にしない', () => {
    expect(plate(MISSION_STRIKE, '空襲！ 敵機 4 機 ・ 東から 2700 m ・ 帰投を急げ', false).slice(0, 3)).toEqual(['', '', '空襲！ 敵機 4 機 ・ 東から 2700 m ・ 帰投を急げ']);
    expect(plate(MISSION_STORM, '北に暴風 900 m', false, 0)[2]).toBe('北に暴風 900 m');
  });
});
