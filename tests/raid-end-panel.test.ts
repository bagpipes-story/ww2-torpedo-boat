// 殴り込みの夜の終わりの板（v0.13.9 の友軍艦の追加装備 15 品。ユーザーの要望 2026-12-24）: 持っていない夜の行は 1 字も変わらない・追加装備の数があれば「弾頭」「重巡」「装備:」の分だけ増える・
// 英語も同じ分かれと同じ数・どの行も板の幅の内（日本語は縮めない・英語は 0.8 倍まで）・9 行の板も 8 行の時と同じ高さ・世界の記録から数を作る所。知らせ 3 つの文と調子もここで見る。
import { describe, expect, it } from 'vitest';
import { RAID_END_UI, raidEndButtonX, raidEndCellW } from '../src/config/raid-end-config';
import { RAID_EV_FLAG_CALL, RAID_EV_SONAR, RAID_EV_STAR } from '../src/core/raid-events';
import { RAID_TIER_AV, RAID_TIER_CA } from '../src/core/raid-refit';
import { RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIN, RAID_END_WIPED, RAID_FLAGSHIP } from '../src/core/raid-types';
import { RAID_TONE_GOOD, raidEndCountsOf, raidEndLinesJa, raidEventJa, raidEventTone, type RaidEndCounts } from '../src/ui/raid-lines';
import { raidEndLinesEn, raidEventEn } from '../src/ui/raid-lines-en';
import { raidEndDoc, raidEndNoteRows, raidEndShown, type RaidEndTile } from '../src/ui/raid-end-doc';
import { topLinePx } from './top-line-kit';
import { textWidthPx } from './pt-ui-kit';
import { raidSetup } from './raid-kit';
import { createRaidWorld } from '../src/core/raid-world';
import { raidForceOf } from '../src/systems/raid-setup';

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
      for (const t of [raidEventJa(k, 3, 0), raidEventEn(k, 3, 0)]) expect(topLinePx(t), t).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('夜の終わりの文書（ui/raid-end-doc。v0.13.20）: 題と行を切るだけ', () => {
  it('艇がみな沈んで終わった夜の題は「全滅」（撃ち尽くした・勝ち・夜明けはそのまま）', () => {
    const w = (end: number, ...afloat: boolean[]): Parameters<typeof raidEndShown>[0] => ({ end, boats: afloat.map((a) => ({ afloat: a })) }) as unknown as Parameters<typeof raidEndShown>[0];
    expect(raidEndShown(w(RAID_END_SPENT, false, false, false))).toBe(RAID_END_WIPED);
    expect(raidEndShown(w(RAID_END_SPENT, false, true, false))).toBe(RAID_END_SPENT);
    expect(raidEndShown(w(RAID_END_WIN, false, false))).toBe(RAID_END_WIN);
    expect(raidEndShown(w(RAID_END_DAWN, false, false))).toBe(RAID_END_DAWN);
  });
  const FULL: RaidEndCounts = { ...OLD, flagHits: 21, flagWarhead: 3, flagGun: 12, sonarTurns: 5, starShells: 6, flagCalls: 2, air: { flares: 4, bombs: 7, bombHits: 1, downed: 5, byShips: 3 } };
  const cases: [string, string[], boolean, boolean][] = [
    ['勝利 — 旗艦を撃沈', ['15 面が開いた', 'ストア +1,530（計 12,345 点）', ...raidEndLinesJa(FULL)], true, true],
    ['夜明け — 旗艦を取り逃がした', raidEndLinesJa(OLD), false, false],
    ['Victory — flagship sunk', ['Stage 15 is open', 'Store +1,530 (12,345 pts)', ...raidEndLinesEn(FULL, 'Rearguard destroyer')], true, true],
    ['Out of torpedoes', raidEndLinesEn(OLD, 'Rearguard destroyer'), false, false],
  ];
  const bare = (s: string): string => s.replace(/[\s・·—/]/g, '');
  const cell = (q: RaidEndTile): string => q.label + q.value + q.of + q.unit + q.note;
  it('字は 1 つも落とさない・足さない（日本語と英語、面の進みとストアの行の有無）', () => {
    for (const [title, lines, note, store] of cases) {
      const d = raidEndDoc(title, lines, note, store);
      const out = [d.word, d.reason, d.progress, ...(d.store ? [cell(d.store)] : []), ...d.tiles.map(cell), ...d.facts, d.ident].join('');
      const sorted = (s: string): string => [...bare(s)].sort().join('');
      expect(sorted(out), title).toBe(sorted(title + lines.join('')));
      expect(d.tiles).toHaveLength(4);
      expect(d.tiles.every((q) => q.label !== '' && /^\d+$/.test(q.value)), title).toBe(true);
    }
  });
  it('升: 数と分母が並び、注は括弧の中・命中の升の注は撃った本数。大きい数でも升の幅に 16 px 以上で収まる（W 1280）', () => {
    const d = raidEndDoc(cases[0]![0], cases[0]![1], true, true);
    expect(d.word).toBe('勝利');
    expect(d.reason).toBe('旗艦を撃沈');
    expect(d.tiles.map((q) => [q.value, q.of])).toEqual([['36', '38'], ['2', '14'], ['16', ''], ['11', '24']]);
    expect(d.tiles[2]!.note).toBe('撃った魚雷 86 本');
    expect(d.store).toMatchObject({ value: '+1,530', note: '（計 12,345 点）' });
    const w = raidEndCellW(1280) - 2 * RAID_END_UI.PAD + 6;
    for (const [title, lines, note, store] of cases) for (const q of raidEndDoc(title, lines, note, store).tiles) {
      expect(textWidthPx(q.label, RAID_END_UI.LABEL_PX), q.label).toBeLessThanOrEqual(w * (RAID_END_UI.LABEL_PX / 16));
      for (const row of raidEndNoteRows(q.note, w / RAID_END_UI.NOTE_PX).split('\n')) expect(textWidthPx(row, RAID_END_UI.NOTE_PX), row).toBeLessThanOrEqual(w);
    }
  });
  it('ボタン 3 つは重ならず画面の内（どの幅でも）', () => {
    for (const W of [1280, 1304, 1344]) {
      const x = [0, 1, 2].map((i) => raidEndButtonX(i, W));
      expect(x[1]! - x[0]!).toBeGreaterThan(RAID_END_UI.BTN_W + 20);
      expect(x[2]! - x[1]!).toBeGreaterThan(RAID_END_UI.BTN_W + 20);
      expect(x[2]! + RAID_END_UI.BTN_W).toBeLessThanOrEqual(W);
    }
  });
});
