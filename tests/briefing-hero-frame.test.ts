// 出撃準備の一枚絵の置き方（v0.13.5。ui/briefing-hero-frame）: 幅 1560 からはどの任務でも手前の艇の全部が右の柱の左に見え、絵の継ぎ目（右の縁の鏡の写し）は右の柱の後ろ、上下左右に絵の無い所が出ない。
import { describe, expect, it } from 'vitest';
import { POSTER_H, POSTER_W } from '../src/assets/poster-scene';
import { getCampaigns, playableMissionIds } from '../src/config/campaign-data';
import { gameData } from '../src/config/game-data';
import { POSTERS } from '../src/config/title-poster-config';
import { briefHeroFrame, briefMoonVeil } from '../src/ui/briefing-hero-frame';
import { BRIEF_WIDTHS, missionLayoutJa } from './briefing-layout-kit';

const IDS = getCampaigns(gameData).flatMap((c) => playableMissionIds(gameData, c.id));

describe('一枚絵の行き先', () => {
  it.each(BRIEF_WIDTHS)('幅 %i: 絵の無い所が出ない・継ぎ目は右の柱の左端より右', (W) => {
    for (const id of IDS) {
      const { l } = missionLayoutJa(id, false, W);
      const f = briefHeroFrame(id, l);
      const right = f.ox + POSTER_W * f.z;
      expect([f.ox <= 0, f.oy <= 0, f.oy + POSTER_H * f.z >= 720, right + POSTER_W * f.z >= W], id).toEqual([true, true, true, true]);
      expect(right, id).toBeGreaterThan(l.rail.cta.x + 40);
    }
  });
  it.each([1560, 1584])('幅 %i: 手前の艇の艇首から艇尾までが右の柱の左（左の列の下へは 190 px まで＝字の後ろは暗がり）', (W) => {
    for (const id of IDS) {
      const { l } = missionLayoutJa(id, false, W);
      const f = briefHeroFrame(id, l);
      const b = POSTERS[id]!.boats.reduce((a, q) => (q.len > a.len ? q : a)); // 一番手前（us_01 は後ろに僚艇）
      const [x0, x1] = [b.x - b.len / 2, b.x + b.len / 2].map((x) => f.ox + x * f.z) as [number, number];
      expect(x1, id).toBeLessThanOrEqual(l.rail.cta.x + 4);
      expect(x0, id).toBeGreaterThan(32 + l.L - 190);
    }
  });
});

describe('題の後ろの月', () => {
  const f = { z: 1.12, ox: -100, oy: -10 };
  it('字の右端より右へ離れた月はそのまま、重なる・触れる月だけ沈める。題の段より下の月は沈めない', () => {
    expect(briefMoonVeil(undefined, f, 600)).toBeNull();
    expect(briefMoonVeil({ x: 800, y: 100, r: 20 }, f, 600)).toBeNull();
    expect(briefMoonVeil({ x: 600, y: 100, r: 20 }, f, 600)).toMatchObject({ x: expect.closeTo(572), y: expect.closeTo(102), r: expect.closeTo(22.4) });
    expect(briefMoonVeil({ x: 600, y: 300, r: 20 }, f, 600)).toBeNull();
  });
});
