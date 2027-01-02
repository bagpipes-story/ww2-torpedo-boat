// 殴り込みの夜の終わりの板（v0.13.9 の友軍艦の追加装備 15 品。ユーザーの要望 2026-12-24）: 持っていない夜の行は 1 字も変わらない・追加装備の数があれば「弾頭」「重巡」「装備:」の分だけ増える・
// 英語も同じ分かれと同じ数・どの行も板の幅の内（日本語は縮めない・英語は 0.8 倍まで）・9 行の板も 8 行の時と同じ高さ・世界の記録から数を作る所。知らせ 3 つの文と調子もここで見る。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RAID_END_ICON_W, RAID_END_TICK, RAID_END_UI, raidEndButtonX } from '../src/config/raid-end-config';
import { RAID_EV_FLAG_CALL, RAID_EV_SONAR, RAID_EV_STAR } from '../src/core/raid-events';
import { RAID_TIER_AV, RAID_TIER_CA } from '../src/core/raid-refit';
import { RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIN, RAID_END_WIPED, RAID_FLAGSHIP } from '../src/core/raid-types';
import { RAID_TONE_GOOD, raidEndCountsOf, raidEndLinesJa, raidEventJa, raidEventTone, type RaidEndCounts } from '../src/ui/raid-lines';
import { raidEndLinesEn, raidEventEn } from '../src/ui/raid-lines-en';
import { raidEndDoc, raidEndFact, raidEndRuns, raidEndShown, type RaidEndTile } from '../src/ui/raid-end-doc';
import { raidEndOf, raidEndPitch, raidEndStrip, raidEndTable } from '../src/ui/raid-end-layout';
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
  it('v0.14.0: ロケット弾の斉射は「装備:」の行の最後（撃った夜だけ。日本語と英語）', () => {
    const c = { ...ALL, starShells: 0, rocketSalvos: 14 };
    expect(raidEndLinesJa(c)[5]).toBe('装備: 回避の転舵 5 回・旗艦を照らした 2 回・ロケット弾 14 回');
    expect(raidEndLinesEn(c, '')[5]).toBe('Gear: 5 evasive turns · flagship lit 2× · 14 rocket salvos');
    expect(raidEndLinesJa({ ...ALL, rocketSalvos: 14 })).toEqual(raidEndLinesJa(ALL)); // ほかの 3 つが並ぶ夜は幅に収まらない＝出さない
    expect(raidEndLinesEn({ ...ALL, rocketSalvos: 14 }, '')).toEqual(raidEndLinesEn(ALL, ''));
    expect(raidEndLinesEn({ ...OLD, rocketSalvos: 1 }, '')[5]).toBe('Gear: 1 rocket salvo');
    expect(raidEndLinesJa({ ...ALL, rocketSalvos: 0 })).toEqual(raidEndLinesJa(ALL));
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
    expect(raidEndCountsOf(w, 'x')).toMatchObject({ flagHits: 0, flagGun: 0, flagWarhead: 0, sonarTurns: 0, starShells: 0, flagCalls: 0, rocketSalvos: 0, air: { downed: 0, byShips: 0 } });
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
    ['夜明け — 旗艦を取り逃がした', raidEndLinesJa({ ...FULL, starShells: 0, sonarTurns: 25, flagCalls: 12, rocketSalvos: 24 }), false, false],
    ['Dawn', raidEndLinesEn({ ...FULL, starShells: 0, sonarTurns: 25, flagCalls: 12, rocketSalvos: 24 }, ''), false, false],
  ];
  const bare = (s: string): string => s.replace(/[\s・·—/:]/g, '');
  const cell = (q: RaidEndTile): string => q.label + q.value + q.of + q.unit + q.note + q.extra;
  it('字は 1 つも落とさない・足さない（日本語と英語、面の進みとストアの行の有無）', () => {
    for (const [title, lines, note, store] of cases) {
      const d = raidEndDoc(title, lines, note, store);
      const out = [d.word, d.reason, d.progress, ...(d.store ? [cell(d.store)] : []), ...d.tiles.map(cell), ...d.facts.map((f) => f.head + f.items.join('')), d.ident].join('');
      const sorted = (s: string): string => [...bare(s)].sort().join('');
      expect(sorted(out), title).toBe(sorted(title + lines.join('')));
      expect(d.tiles).toHaveLength(4);
      expect(d.tiles.every((q) => q.label !== '' && /^\d+$/.test(q.value)), title).toBe(true);
    }
  });
  it('升: 数と分母が並び、命中の升の注は撃った本数と銃撃で爆発した本数・沈んだ艇の升の注は友軍艦', () => {
    const d = raidEndDoc(cases[0]![0], cases[0]![1], true, true);
    expect(d.word).toBe('勝利');
    expect(d.reason).toBe('旗艦を撃沈');
    expect(d.tiles.map((q) => [q.value, q.of])).toEqual([['36', '38'], ['2', '14'], ['16', ''], ['11', '24']]);
    expect([d.tiles[2]!.note, d.tiles[2]!.extra]).toEqual(['撃った魚雷 86 本', '敵の銃撃で爆発 15 本']);
    expect(d.tiles[3]!.extra).toBe('友軍艦 4/4 隻');
    expect(d.store).toMatchObject({ value: '+1,530', note: '（計 12,345 点）' });
    // 升に入らない行は「頭と、数の並び」の表に（日本語の短い形・長い形と英語）
    expect(d.facts).toEqual([
      { head: 'ブラックキャットの航過', items: ['9 回', '命中 2'] },
      { head: '水上機', items: ['照明弾 4', '爆弾 7（命中 1）', '撃墜 5（重巡 3）'] },
      { head: '装備', items: ['回避の転舵 5 回', '星弾 6 発', '旗艦を照らした 2 回'] },
    ]);
    expect(raidEndFact('敵の水上機: 照明弾 4 発 ・ 爆弾 7 発（命中 0）・ 撃墜 1 機').items).toEqual(['照明弾 4 発', '爆弾 7 発（命中 0）', '撃墜 1 機']);
    expect(raidEndDoc(cases[2]![0], cases[2]![1], true, true).facts).toEqual([
      { head: 'Black Cat runs', items: ['9 (2 hit)'] },
      { head: 'Planes', items: ['4 flares', '7 bombs (1 hit)', 'downed 5 (ships 3)'] },
      { head: 'Gear', items: ['5 evasive turns', '6 star shells', 'flagship lit 2×'] },
    ]);
    expect(raidEndRuns('爆弾 7 発（命中 0）').map((r) => (r.num ? `[${r.text}]` : r.text)).join('')).toBe('爆弾 [7] 発（命中 [0]）');
    // 水上機母艦も水上機も装備も無い夜は表なし
    expect(raidEndDoc('全滅', raidEndLinesJa({ ...OLD, flagGun: 0, catRuns: null, air: null }), false, false).facts).toEqual([]);
  });
  const m = (t: string, px: number): number => textWidthPx(t, px);
  it('数の帯: 升は端から端まで続き重ならない・題と印と数と注（16 px）が中に収まる・ストアの無い夜は升が幅いっぱい（W 1280・1304・1344）', () => {
    const { M, PAD, NUM_PX, HERO_PX, OF_PX, NOTE_PX, LABEL_PX, TOTAL_W, NOTE_DY, NOTE_LH, BAR_DY, STRIP_H } = RAID_END_UI;
    for (const W of [1280, 1304, 1344]) for (const [title, lines, note, store] of cases) {
      const d = raidEndDoc(title, lines, note, store);
      const lay = raidEndStrip(W, d, m);
      expect(lay.total === null).toBe(d.store === null);
      let x: number = M;
      lay.cells.forEach((c, i) => {
        const q = d.tiles[i]!;
        const w = c.w - 2 * PAD + 0.01;
        expect(c.x).toBeCloseTo(x, 6);
        x += c.w;
        expect(m(q.label, LABEL_PX) + RAID_END_ICON_W[i]! - 8, `${W} ${q.label}`).toBeLessThanOrEqual(w);
        expect(m(q.value, i === 0 ? HERO_PX : NUM_PX) + 5 + m(raidEndOf(q), OF_PX), `${W} ${q.label}`).toBeLessThanOrEqual(w);
        expect(c.notes.length).toBeLessThanOrEqual(2);
        for (const n of c.notes) expect(m(n, NOTE_PX), `${W} ${n}`).toBeLessThanOrEqual(w);
        if (c.notes.length > 0) expect(NOTE_DY + c.notes.length * NOTE_LH).toBeLessThanOrEqual(BAR_DY); // 注は下の帯に掛からない
      });
      expect(x).toBeCloseTo(W - M - (d.store ? TOTAL_W : 0), 6);
      if (lay.total) {
        expect(NOTE_DY + lay.total.notes.length * NOTE_LH).toBeLessThanOrEqual(STRIP_H);
        for (const n of lay.total.notes) expect(m(n, NOTE_PX), n).toBeLessThanOrEqual(TOTAL_W - 2 * PAD);
      }
    }
    // 支度金の夜・保存できなかった夜の長い注も 3 行まで（字は落とさない）
    for (const s of ['ストア +5,400 ・ 開店 +3,000（計 1,234,567 点・保存できず）', 'Store +5,400 · opening bonus +3,000 (total 1,234,567 pts, not saved)', 'ストア +500（計 12,345 点） ・ 試し（保存しない）']) {
      const d = raidEndDoc('全滅', [s, ...raidEndLinesJa(OLD)], false, true);
      const notes = raidEndStrip(1280, d, m).total!.notes;
      expect(notes.length, s).toBeLessThanOrEqual(3);
      expect(notes.join('').replace(/[\s・·]/g, '')).toBe(d.store!.note.replace(/[\s・·]/g, '')); // 折った所の区切りの点だけは消える
    }
    expect(raidEndStrip(1304, raidEndDoc(cases[0]![0], cases[0]![1], true, true), m).total!.notes).toEqual(['計 12,345 点']); // 全部を包む括弧は外す
  });
  it('左の列の表: 列がそろい、右上へ寄せた旗艦に掛からない幅に収まる（日本語と英語・全部の行がある夜）', () => {
    for (const [title, lines, note, store] of cases) {
      const t = raidEndTable(raidEndDoc(title, lines, note, store).facts, m);
      expect(t.w, title).toBeLessThanOrEqual(RAID_END_UI.TEXT_MAX_W);
      const starts = t.rows.map((r) => r.runs[0]!.x);
      expect(new Set(starts).size, title).toBeLessThanOrEqual(1);
      for (const r of t.rows) for (let i = 1; i < r.runs.length; i++) expect(r.runs[i]!.x).toBeGreaterThan(r.runs[i - 1]!.x);
    }
  });
  it('帯の目盛りは 1 本・1 隻ごと。細くなりすぎる数（深い面の旗艦）は 1 本の帯', () => {
    expect(raidEndPitch(240, 38)).toBeCloseTo(240 / 38);
    expect(raidEndPitch(240, 24)).toBe(10);
    expect(raidEndPitch(240, 83)).toBe(0);
    expect(raidEndPitch(240, 0)).toBe(0);
    expect(RAID_END_TICK.gap).toBeLessThan(RAID_END_TICK.min / 2);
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

describe('夜の終わりの画面の配線（ui/raid-end-panel・raid-end-camera・ui/battle-hud。Phaser を読むのでソースで結ぶ）', () => {
  const src = (p: string): string => readFileSync(join(__dirname, '../src', p), 'utf8');
  it('ボタンは 0.7 秒から効き、行き先は 編成へ・もう一度・次の面へ。金は次の面が開いていれば次の面へ・でなければもう一度', () => {
    const p = src('ui/raid-end-panel.ts');
    expect(p).toContain('tap, RESULT_INPUT_DELAY_MS);');
    expect(src('config/ui-config.ts')).toContain('export const RESULT_INPUT_DELAY_MS = 700;');
    expect(p).toContain('add(0, pick(RAID_TO_MENU_JA, RAID_END_EN.toMenu), false, () => on.menu()),');
    expect(p).toContain('add(1, pick(RAID_RETRY_JA, RAID_END_EN.retry), !open, () => on.retry()),');
    expect(p).toContain('add(2, pick(RAID_NEXT_JA, RAID_END_EN.next), open, () => on.next()),');
    expect(p).toContain('this.buttons[2]!.setEnabled(open);');
  });
  it('計器は決着で引っ込み始め、画面が出る時に層ごと隠れる。カメラは世界の場面の update の後に書き、場面を出る時に外す', () => {
    const h = src('scenes/raid-hud-scene.ts');
    expect(h).toContain('this.hud!.leave();');
    expect(h).toContain('if (leftMs <= STAMP_OUT_MS) hud.close();');
    expect(h).toContain('const STAMP_OUT_MS = 320;');
    expect(src('ui/stamp.ts')).toContain('const FADE_S = 0.32;');
    expect(h).toContain('this.endCamera?.destroy();');
    const c = src('ui/raid-end-camera.ts');
    expect(c).toContain('world.events.on(Phaser.Scenes.Events.POST_UPDATE, this.step, this);');
    expect(c).toContain('this.world.events.off(Phaser.Scenes.Events.POST_UPDATE, this.step, this);');
  });
});
