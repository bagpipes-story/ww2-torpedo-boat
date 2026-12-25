// 殴り込みの夜の終わりの板（v0.13.9 の友軍艦の追加装備 15 品。ユーザーの要望 2026-12-24）: 持っていない夜の行は 1 字も変わらない・追加装備の数があれば「弾頭」「重巡」「装備:」の分だけ増える・
// 英語も同じ分かれと同じ数・どの行も板の幅の内（日本語は縮めない・英語は 0.8 倍まで）・9 行の板も 8 行の時と同じ高さ・世界の記録から数を作る所。知らせ 3 つの文と調子もここで見る。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  RAID_END_LINES_WIDE_MAX, RAID_END_LINE_GAP, RAID_END_LINE_PX, RAID_END_PANEL_W, RAID_LINE_PX, raidEndLineGap,
} from '../src/config/raid-hud-config';
import { RAID_EV_FLAG_CALL, RAID_EV_SONAR, RAID_EV_STAR } from '../src/core/raid-events';
import { RAID_TIER_AV, RAID_TIER_CA } from '../src/core/raid-refit';
import { RAID_FLAGSHIP } from '../src/core/raid-types';
import { RAID_TONE_GOOD, raidEndCountsOf, raidEndLinesJa, raidEventJa, raidEventTone, type RaidEndCounts } from '../src/ui/raid-lines';
import { raidEndLinesEn, raidEventEn } from '../src/ui/raid-lines-en';
import { textWidthPx } from './pt-ui-kit';
import { raidSetup } from './raid-kit';
import { createRaidWorld } from '../src/core/raid-world';
import { raidForceOf } from '../src/systems/raid-setup';

const PAD = Number(/const PAD = (\d+);/.exec(readFileSync('src/ui/raid-end-panel.ts', 'utf8'))![1]);
const INNER = RAID_END_PANEL_W - 2 * PAD;
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];

/** 14 面・水上機母艦のいる夜（追加装備なし） */
const OLD: RaidEndCounts = {
  stage: 14, stageNameJa: '後衛の駆逐艦', doctrine: 4, autoPick: 2, endS: 243, flagHits: 14, flagHitsToSink: 38, fired: 86, hits: 16, shotDown: 15, escortsSunk: 2, escorts: 14, boatsSunk: 11, boats: 24, alliesSunk: 4, allies: 4,
  alliesMixed: true, flagGun: 5, catRuns: 9, catBombHits: 2, air: { flares: 4, bombs: 7, bombHits: 0, downed: 1 },
};

describe('持っていない夜の板は今までどおり', () => {
  it('日本語・英語の行（数が 0 か無い）。古い数の形（新しい欄なし）も同じ', () => {
    const ja = [
      '旗艦への命中 19/38（うち砲爆撃 5 本ぶん）',
      '撃った魚雷 86 本 ・ 命中 16 本 ・ 敵の銃撃で爆発 15 本',
      '撃沈した護衛 2/14 隻',
      '沈んだ艇 11/24 隻 ・ 友軍艦 4/4 隻 ・ ブラックキャットの航過 9 回・命中 2',
      '敵の水上機: 照明弾 4 発 ・ 爆弾 7 発（命中 0）・ 撃墜 1 機',
      '14 面 後衛の駆逐艦 ・ 方針 自動（包囲連携） ・ 4:03',
    ];
    const zero = { ...OLD, flagWarhead: 0, sonarTurns: 0, starShells: 0, flagCalls: 0, air: { ...OLD.air!, byShips: 0 } };
    expect(raidEndLinesJa(OLD)).toEqual(ja);
    expect(raidEndLinesJa(zero)).toEqual(ja);
    const en = raidEndLinesEn(OLD, 'Rearguard destroyer');
    expect(en[0]).toBe('Flagship hits 19/38 (5 by guns/bombs)');
    expect(en[4]).toBe('Floatplanes: 4 flares · 7 bombs (0 hit) · 1 shot down');
    expect(raidEndLinesEn(zero, 'Rearguard destroyer')).toEqual(en);
    expect(raidEndLinesJa({ ...OLD, flagGun: 0, catRuns: null, air: null })).toHaveLength(5);
  });
});

describe('追加装備の数がある夜', () => {
  const ALL: RaidEndCounts = { ...OLD, flagHits: 21, flagWarhead: 3, flagGun: 12, sonarTurns: 5, starShells: 6, flagCalls: 2, air: { flares: 4, bombs: 7, bombHits: 1, downed: 5, byShips: 3 } };
  it('旗艦への命中に弾頭の分・撃墜に重巡の分・「装備:」の行は水上機の行の下（日本語と英語）', () => {
    const ja = raidEndLinesJa(ALL);
    expect(ja[0]).toBe('旗艦への命中 36/38（うち砲爆撃 12・弾頭 3 本ぶん）');
    expect(ja.slice(4)).toEqual(['水上機: 照明弾 4・爆弾 7（命中 1）・撃墜 5（重巡 3）', '装備: 回避の転舵 5 回・星弾 6 発・旗艦を照らした 2 回', '14 面 後衛の駆逐艦 ・ 方針 自動（包囲連携） ・ 4:03']);
    const en = raidEndLinesEn(ALL, 'Rearguard destroyer');
    expect(en[0]).toBe('Flagship hits 36/38 (12 by guns/bombs, 3 by big warheads)');
    expect(en.slice(4, 6)).toEqual(['Planes: 4 flares · 7 bombs (1 hit) · downed 5 (ships 3)', 'Gear: 5 evasive turns · 6 star shells · flagship lit 2×']);
    expect(en).toHaveLength(ja.length);
    ja.forEach((l, i) => expect(digits(en[i]!), `${l} ⇔ ${en[i]}`).toEqual(digits(l)));
  });
  it('砲の分が無ければ弾頭だけ・沈む本数を超えて見せない・0 でない数だけを並べる・水上機のいない面では沈んだ艇の行の下', () => {
    expect(raidEndLinesJa({ ...ALL, flagHits: 36, flagGun: 0 })[0]).toBe('旗艦への命中 38/38（うち弾頭 3 本ぶん）');
    expect(raidEndLinesEn({ ...ALL, flagHits: 36, flagGun: 0 }, '')[0]).toBe('Flagship hits 38/38 (3 by big warheads)');
    const one = raidEndLinesJa({ ...ALL, sonarTurns: 0, flagCalls: 0, starShells: 1, air: null });
    expect(one[4]).toBe('装備: 星弾 1 発');
    expect(one).toHaveLength(6);
    expect(raidEndLinesEn({ ...ALL, sonarTurns: 1, flagCalls: 0, starShells: 0, air: null }, '')[4]).toBe('Gear: 1 evasive turn');
  });
  it('幅: 新しい形の行は大きい数でも板の内（日本語は縮めない・英語は 0.8 倍まで縮めて収まる）', () => {
    const big: RaidEndCounts = { ...ALL, flagHits: 20, flagGun: 25, flagWarhead: 10, flagHitsToSink: 55, sonarTurns: 88, starShells: 88, flagCalls: 12, air: { flares: 12, bombs: 24, bombHits: 9, downed: 12, byShips: 12 } };
    const ja = raidEndLinesJa(big);
    const en = raidEndLinesEn(big, 'Rearguard destroyer');
    for (const i of [0, 4, 5]) {
      expect(textWidthPx(ja[i]!, RAID_END_LINE_PX), ja[i]).toBeLessThanOrEqual(INNER);
      expect(textWidthPx(en[i]!, RAID_END_LINE_PX) * 0.8, en[i]).toBeLessThanOrEqual(INNER);
    }
    expect(INNER).toBe(712);
  });
  it('板を超える日本語の行（水上機母艦のいる夜の沈んだ艇の行）は 16 px 以上に縮めて板の内・超えない行は縮めない（前は左右へはみ出していた）', () => {
    const src = readFileSync('src/ui/raid-end-panel.ts', 'utf8');
    expect(src).toContain('this.objs.push(fitLine(scene.add.text(');
    expect(src).toContain('const k = Math.max(16 / RAID_END_LINE_PX, JA_LINE_W / t.width);');
    expect(src).toContain('const JA_LINE_W = RAID_END_PANEL_W - PAD;');
    const W = RAID_END_PANEL_W - PAD;
    expect(textWidthPx(raidEndLinesJa(OLD)[3]!, RAID_END_LINE_PX)).toBeGreaterThan(RAID_END_PANEL_W);
    // 一番多い夜（24 隻・4 隻・7 機 × 4 隻の航過）でも 16 px で収まる
    const most = raidEndLinesJa({ ...OLD, boatsSunk: 24, alliesSunk: 4, catRuns: 199, catBombHits: 60 })[3]!;
    expect(textWidthPx(most, 16), most).toBeLessThanOrEqual(W);
    raidEndLinesJa(OLD).forEach((l, i) => i !== 3 && expect(textWidthPx(l, RAID_END_LINE_PX), l).toBeLessThanOrEqual(W));
  });
  it('高さ: 9 行の板（面の進み・ストア・6 行＋装備）は行の間を詰めて 8 行の時と同じ。8 行までは今までの間', () => {
    const h = (n: number): number => n * (RAID_END_LINE_PX + raidEndLineGap(n));
    expect(RAID_END_LINES_WIDE_MAX).toBe(2 + raidEndLinesJa(OLD).length);
    expect(2 + raidEndLinesJa(ALL).length).toBe(9);
    for (let n = 1; n <= 8; n++) expect(raidEndLineGap(n)).toBe(RAID_END_LINE_GAP);
    expect(h(9)).toBe(h(8));
    expect(readFileSync('src/ui/raid-end-panel.ts', 'utf8')).toContain('const step = RAID_END_LINE_PX + raidEndLineGap(lines.length);');
  });
  it('数は世界の記録から: 旗艦への命中（hitsTaken）は 魚雷 ＋ 砲と爆弾 ＋ 弾頭 に分かれる・撃墜は重巡の分つき', () => {
    const w = createRaidWorld(raidSetup(10), raidForceOf(1, 2, 'auto', [1, 2], [RAID_TIER_CA, RAID_TIER_AV]), 1);
    expect(raidEndCountsOf(w, 'x')).toMatchObject({ flagHits: 0, flagGun: 0, flagWarhead: 0, sonarTurns: 0, starShells: 0, flagCalls: 0, air: { downed: 0, byShips: 0 } });
    w.ships[RAID_FLAGSHIP]!.hitsTaken = 20;
    w.flagGunTorpedoes = 6;
    w.flagWarheadExtra = 3;
    w.sonarTurns = 4;
    w.starShells = 7;
    w.shipAaDowned = 2;
    w.air!.downed = 3;
    w.cats!.flagCalls = 1;
    const c = raidEndCountsOf(w, 'x');
    expect(c).toMatchObject({ flagHits: 11, flagGun: 6, flagWarhead: 3, sonarTurns: 4, starShells: 7, flagCalls: 1, air: { downed: 3, byShips: 2 } });
    expect(raidEndLinesJa(c)[0]).toContain('旗艦への命中 20/');
    const none = createRaidWorld(raidSetup(1), raidForceOf(1, 1, 'auto'), 1);
    expect(raidEndCountsOf(none, 'x')).toMatchObject({ flagCalls: 0, air: null });
  });
});

describe('友軍艦の追加装備の知らせ（上中央 3 行目）', () => {
  it('文（日本語と英語・同じ数）と調子はよい知らせ・行の幅の内', () => {
    expect([raidEventJa(RAID_EV_SONAR, 1, 0), raidEventEn(RAID_EV_SONAR, 1, 0)]).toEqual(['駆逐艦 2 番艦が魚雷を聞きつけて転舵', 'Destroyer 2 hears a torpedo and turns']);
    expect([raidEventJa(RAID_EV_STAR, 0, 0), raidEventEn(RAID_EV_STAR, 0, 0)]).toEqual(['軽巡が星弾で敵艦を照らした', 'Light cruiser lights the enemy: star shell']);
    expect([raidEventJa(RAID_EV_FLAG_CALL, 0, 0), raidEventEn(RAID_EV_FLAG_CALL, 0, 0)]).toEqual(['ブラックキャットが旗艦を照らした — 突撃の好機', 'Black Cat lights the flagship — attack now']);
    for (const k of [RAID_EV_SONAR, RAID_EV_STAR, RAID_EV_FLAG_CALL]) {
      expect(raidEventTone(k)).toBe(RAID_TONE_GOOD);
      for (const t of [raidEventJa(k, 3, 0), raidEventEn(k, 3, 0)]) expect(textWidthPx(t, RAID_LINE_PX), t).toBeLessThanOrEqual(2 * (1280 - 112 - 8 - 640));
    }
  });
});
