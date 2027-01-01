// 一時停止の画面（v0.13.12 で作り直し。config/pause-config・ui/pause-status・pause-chart-model・pause-raid-map・core/track-log）: どの幅でも物が画面の内で重ならない・日本語と英語の字が 16 px 以上で入る・
// 13 任務の達成の条件が 4 行で入り升が下の段にかからない・升の数は HUD と同じ・海図と戦況図に見えていない敵の情報が無い・航跡は決まった数で全部の道が残る・開いて閉じても世界と HUD は同じ（配線）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { missionAchieveEn, missionAchieveJa } from '../src/config/briefing-data';
import { getCampaigns, playableMissionIds } from '../src/config/campaign-data';
import { gameData } from '../src/config/game-data';
import {
  PAUSE_BOTTOM, PAUSE_CELL, PAUSE_CELL_JA, PAUSE_CHART_JA, PAUSE_COLOR, PAUSE_DOCTRINE_NOTE, PAUSE_DOCTRINE_NOTE_JA, PAUSE_FLAG_JA, PAUSE_HEAD, PAUSE_MAP_JA, PAUSE_MISSION, PAUSE_PANEL, PAUSE_RAID, PAUSE_TAG_JA, PAUSE_UNIT_JA, PAUSE_X,
  pauseButtonRect, pauseChartRect, pauseDoctrineRect, pauseLeftW, pauseMissionPlan, pausePanelRect, type PauseWord,
} from '../src/config/pause-config';
import { RAID_PAUSE_NOTE_JA, RAID_PAUSE_QUIT_JA, RAID_PAUSE_QUIT_SUB_JA } from '../src/config/raid-hud-config';
import { SFX_PAUSE_OPEN } from '../src/config/sfx-config';
import { STAGE_M, type StageRect } from '../src/config/store-stage-config';
import { TITLE_MUSIC_OFF_JA, TITLE_MUSIC_ON_JA, TITLE_SOUND_OFF_JA, TITLE_SOUND_ON_JA } from '../src/config/title-layout-config';
import type { BoatTelemetry } from '../src/core/boat-telemetry';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_IDS, raidStageNameJa } from '../src/core/raid-data';
import { RAID_FLAGSHIP } from '../src/core/raid-types';
import { directSortie } from '../src/core/sortie';
import { TrackLog } from '../src/core/track-log';
import { MISSIONS_EN } from '../src/i18n/en/data-missions';
import { PAUSE_EN } from '../src/i18n/en/pause';
import { RAID_DOCTRINE_DESC_EN, raidFlagshipClassEn } from '../src/i18n/en/raid';
import { EN_TITLE } from '../src/i18n/en/title';
import { setLang } from '../src/i18n/lang';
import { buildWorldSetup } from '../src/systems/world-setup';
import { chartNames } from '../src/ui/briefing-chart-names';
import { pauseChart } from '../src/ui/pause-chart-model';
import { raidPauseMap } from '../src/ui/pause-raid-map';
import { missionCells, raidCells } from '../src/ui/pause-status';
import { raidStageEn, raidStageNameEn } from '../src/ui/raid-lines-en';
import { raidStageJa } from '../src/ui/raid-lines';
import { RAID_DOCTRINE_DESC_JA, raidEnemyNameJa } from '../src/ui/raid-menu-texts';
import { wrapPara } from '../src/ui/store-info-layout';
import { tele, textWidthPx } from './pt-ui-kit';
import { RAID_RULES, raidWorld } from './raid-kit';
import { buildRaidSetup } from '../src/systems/raid-setup';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const menuConst = (name: string): string => new RegExp(`export const ${name} = '([^']*)';`).exec(src('config/menu-config.ts'))![1]!;
const WIDTHS: number[] = [];
for (let w = 1280; w <= 1584; w += 8) WIDTHS.push(w);
const overlap = (a: StageRect, b: StageRect): boolean => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h && b.y < a.y + a.h;
const fit = (t: string, px: number, w: number): number => Math.min(px, (px * w) / textWidthPx(t, px));
const ok = (t: string, px: number, w: number, min = 16): void => expect(fit(t, px, w), t).toBeGreaterThanOrEqual(min);
const IDS = getCampaigns(gameData).flatMap((c) => playableMissionIds(gameData, c.id));
const N = RAID_DOCTRINE_IDS.length;
/** 自艇の状態の数まで持つ中立のテレメトリ */
const full = (over: Partial<BoatTelemetry> = {}): BoatTelemetry =>
  tele({}, { hp: 80, hpMax: 100, onFire: false, engineDamaged: false, fuel01: 0.5, fuelNeed01: 0.2, fuelEmpty: false, callFlags: 0, torpedoesLeft: 4, hits: 1, crewAlive: 14, crewTotal: 14, atHome: false, homeDx: 100, homeDy: -200, headingDeg: 45, enemyDx: 500, enemyDy: 0, ...over });
afterEach(() => setLang('ja'));

describe('置き方', () => {
  it('論理幅 1,280〜1,584 の全部: 下の段の 4 つ・全体方針の札・右の板は画面の余白の内で重ならず、左の列と右の板の間に止めた戦闘（画面の真ん中の自艇）が見える', () => {
    for (const w of WIDTHS) {
      const bottom = (['quit', 'sound', 'music', 'resume'] as const).map((id) => pauseButtonRect(id, w));
      for (const raid of [false, true]) {
        const rects = [...bottom, pausePanelRect(w, raid), ...(raid ? Array.from({ length: N }, (_, i) => pauseDoctrineRect(i, N, w)) : [])];
        rects.forEach((r, i) => {
          expect(r.x >= STAGE_M - 1e-6 && r.x + r.w <= w - STAGE_M + 1e-6 && r.y >= 0 && r.y + r.h <= 720 - 16, `${w} ${i}`).toBe(true);
          for (let j = i + 1; j < rects.length; j++) expect(overlap(r, rects[j]!), `${w} ${raid} ${i}×${j}`).toBe(false);
        });
        const p = pausePanelRect(w, raid);
        expect(PAUSE_X + pauseLeftW(w)).toBeLessThan(w / 2 - 100);
        expect(p.x).toBeGreaterThan(w / 2 + 100);
        const c = pauseChartRect(w, raid);
        expect(c.x > p.x && c.y > p.y && c.x + c.w < p.x + p.w && c.y + c.h < p.y + p.h).toBe(true);
      }
      // 「やめる」と「再開」は端と端（間に音と曲）・iPhone 15 の横で 44 pt 以上
      expect(bottom.map((r) => r.x)).toEqual([...bottom.map((r) => r.x)].sort((a, b) => a - b));
      expect((PAUSE_BOTTOM.h * 852) / 1560).toBeGreaterThanOrEqual(44);
    }
  });
  it('13 任務 × ハード × 日本語と英語: 達成の条件は 4 行まで・［任務］が 2 行でも、升の数と帯が下の段の上に収まる', () => {
    expect(IDS.length).toBe(13);
    const w = pauseLeftW(1280);
    for (const id of IDS) for (const hard of [false, true]) for (const t of [missionAchieveJa(gameData, id, hard), missionAchieveEn(gameData, id, hard)]) {
      const lines = wrapPara(t, PAUSE_MISSION.condPx, w).length;
      const goal = ['us_01', 'us_03', 'us_05', 'us_07', 'jp_01', 'jp_03', 'jp_04'].includes(id) ? 2 : 0; // 成否の数のある任務（ui/objective-specs）
      expect(lines, `${id} ${t}`).toBeLessThanOrEqual(PAUSE_MISSION.condLines);
      const y = pauseMissionPlan(2, true, lines, goal, 2);
      expect(y.rowH, id).toBeGreaterThanOrEqual(PAUSE_CELL.barDy + PAUSE_CELL.barH + 8);
      expect(y.gridY + 2 * y.rowH, id).toBeLessThanOrEqual(PAUSE_BOTTOM.y - 10);
    }
    expect(pauseMissionPlan(1, false, 1, 0, 2).rowH).toBe(PAUSE_CELL.rowMax);
  });
});

describe('字の収まり（一番狭い 1,280。縮めても 16 px 以上）', () => {
  const W = 1280;
  const w = pauseLeftW(W);
  it('頭・札・升の題・板の頭と一言・ボタン（日本語と英語）', () => {
    for (const t of [menuConst('PAUSE_NOTE_JA'), RAID_PAUSE_NOTE_JA, PAUSE_EN.note, PAUSE_EN.raidNote]) ok(t, PAUSE_HEAD.notePx, w);
    for (const t of [PAUSE_TAG_JA, PAUSE_EN.tag]) ok(Object.values(t).join(' ・ '), PAUSE_MISSION.tagPx, w);
    const cw = w / PAUSE_CELL.cols - 4;
    for (const t of [...Object.values(PAUSE_CELL_JA), ...Object.values(PAUSE_EN.cell), `${PAUSE_CELL_JA.fire}・${PAUSE_CELL_JA.engine}`]) ok(t, PAUSE_CELL.labelPx, cw, 15.5);
    for (const [c, m] of [[PAUSE_CHART_JA, PAUSE_MAP_JA], [PAUSE_EN.chart, PAUSE_EN.map]] as const) {
      const iw = pausePanelRect(W, false).w - 2 * PAUSE_PANEL.headPad;
      for (const r of [c.homeIn, c.home('12,300')]) expect(textWidthPx(c.head, PAUSE_PANEL.headPx) + 10 + textWidthPx(r, PAUSE_PANEL.headPx), r).toBeLessThanOrEqual(iw);
      expect(textWidthPx(m.head, PAUSE_PANEL.headPx) + 10 + textWidthPx(m.flag('12,300'), PAUSE_PANEL.headPx)).toBeLessThanOrEqual(iw);
      for (const t of [c.detect('1,440'), c.track, m.note]) ok(t, PAUSE_PANEL.notePx, iw);
    }
    const inner = pauseButtonRect('quit', W).w - 20;
    for (const t of [menuConst('PAUSE_QUIT_JA'), RAID_PAUSE_QUIT_JA, PAUSE_EN.quit, PAUSE_EN.raidQuit]) expect(textWidthPx(t, PAUSE_BOTTOM.quitPx), t).toBeLessThanOrEqual(inner);
    for (const t of [menuConst('PAUSE_QUIT_SUB_JA'), RAID_PAUSE_QUIT_SUB_JA, PAUSE_EN.quitSub, PAUSE_EN.raidQuitSub]) expect(textWidthPx(t, PAUSE_BOTTOM.quitSubPx), t).toBeLessThanOrEqual(inner);
    for (const t of [TITLE_SOUND_ON_JA, TITLE_SOUND_OFF_JA, TITLE_MUSIC_ON_JA, TITLE_MUSIC_OFF_JA, EN_TITLE.soundOn, EN_TITLE.soundOff, EN_TITLE.musicOn, EN_TITLE.musicOff]) ok(t, PAUSE_BOTTOM.togglePx, pauseButtonRect('sound', W).w - 20, 18);
  });
  it('任務の名と日付・場所（13 任務）・面の名と旗艦の行（1〜30 面）・方針の説明は札の上に収まる', () => {
    for (const id of IDS) {
      const m = gameData.missionsSeed.missions.find((x) => x.id === id) as unknown as { title_ja: string };
      for (const t of [m.title_ja, MISSIONS_EN[id]!.title]) ok(t, PAUSE_HEAD.namePx, w, PAUSE_HEAD.namePx * PAUSE_HEAD.nameMinK);
    }
    for (let n = 1; n <= 30; n++) for (const t of [raidStageJa(n, raidStageNameJa(RAID_RULES, n)), raidStageEn(n, raidStageNameEn(RAID_RULES, n))]) ok(t, PAUSE_HEAD.namePx, w, PAUSE_HEAD.namePx * PAUSE_HEAD.nameMinK);
    for (const id of ['ijn_battleship_yamato', 'ijn_battleship_fuso', 'ijn_cruiser_mogami', 'ijn_cruiser_myoko', 'ijn_battleship_kongo']) for (const left of [1, 99, 0]) {
      for (const t of [PAUSE_FLAG_JA(raidEnemyNameJa(gameData, id), left), PAUSE_EN.flag(raidFlagshipClassEn(id), left)]) ok(t, PAUSE_RAID.flagPx, w);
    }
    for (const t of [PAUSE_DOCTRINE_NOTE_JA, PAUSE_EN.doctrineNote]) expect(textWidthPx(t, PAUSE_DOCTRINE_NOTE.px), t).toBeLessThanOrEqual(W - 2 * STAGE_M);
    expect(pauseDoctrineRect(0, N, W).y + pauseDoctrineRect(0, N, W).h + PAUSE_DOCTRINE_NOTE.px * 0.7).toBeLessThanOrEqual(PAUSE_DOCTRINE_NOTE.y);
    expect(PAUSE_DOCTRINE_NOTE.y + PAUSE_DOCTRINE_NOTE.px * 0.7).toBeLessThanOrEqual(PAUSE_BOTTOM.y);
    for (const list of [RAID_DOCTRINE_DESC_JA, RAID_DOCTRINE_DESC_EN]) list.forEach((d, i) => {
      if (i === RAID_DOCTRINE_AUTO) return; // 自動は今選んでいる方針の説明を出す
      const h = Math.min(...PAUSE_RAID.descPx.map((px) => wrapPara(d, px, w).length * px * PAUSE_RAID.descLhK));
      expect(PAUSE_RAID.docY + PAUSE_RAID.descDy + h, d).toBeLessThanOrEqual(PAUSE_RAID.descBottom);
    });
    expect(PAUSE_RAID.gridY + 2 * PAUSE_RAID.rowH).toBeLessThanOrEqual(PAUSE_RAID.docY - 4);
  });
});

describe('今の状態の升（ui/pause-status）', () => {
  const at = (t: BoatTelemetry) => Object.fromEntries(missionCells(t).map((c) => [c.id, c]));
  it('任務: 時計・HP・燃料・魚雷・命中・乗員。数は HUD と同じ丸め・警告は HUD と同じ条件', () => {
    const c = at(full({ hp: 79.2, timeLeftS: 134.2 }));
    expect([c['clock']!.label, c['clock']!.value, c['hp']!.value, c['hp']!.unit, c['fuel']!.value, c['torpedoes']!.value, c['hits']!.value, c['crew']!.unit]).toEqual(['夜明けまで', '2:15', '80', '/ 100', '50', '4', '1', '/ 14']);
    expect(c['fuel']!.bar).toEqual({ k: 0.5, color: PAUSE_COLOR.fuel, need: 0.2 });
    expect([c['hp']!.warn, c['fuel']!.warn, c['crew']!.warn]).toEqual([false, false, false]);
    const bad = at(full({ hp: 20, onFire: true, engineDamaged: true, fuel01: 0.1, crewAlive: 9, atHome: true }));
    expect([bad['hp']!.label, bad['hp']!.warn, bad['hp']!.bar!.color, bad['fuel']!.warn, bad['crew']!.warn]).toEqual(['火災・機関損傷', true, PAUSE_COLOR.warn, true, true]);
    expect(bad['fuel']!.bar!.need).toBeUndefined(); // 輪の中では目盛りを出さない（燃料計と同じ）
    const guns = at(full({ gunMission: true, bargesSunk: 2 }));
    expect([guns['kills']!.value, guns['hits']]).toEqual(['2', undefined]);
  });
  it('時計の題は左上の時計（ui/dawn-lines の clockJa）と同じ分かれ: 夜明け・空襲・救助', () => {
    const dawn = (over: object) => ({ ...tele().dawn, ...over });
    const label = (t: BoatTelemetry) => missionCells(t)[0]!;
    expect(label(full({ dawn: dawn({ reached: true, daylightS: 12.6 }) }))).toMatchObject({ label: '夜明けの後', value: '+0:12', warn: true });
    expect(label(full({ dawn: dawn({ dayStart: true }) })).label).toBe('空襲が去るまで');
    expect(label(full({ rescue: {} as BoatTelemetry['rescue'] & object })).label).toBe('救助の時間');
    setLang('en');
    expect(label(full()).label).toBe('Dawn in');
  });
  it('日本語と英語で升の鍵が同じ・殴り込みは世界の数そのもの', () => {
    expect(Object.keys(PAUSE_EN.cell).sort()).toEqual((Object.keys(PAUSE_CELL_JA) as PauseWord[]).sort());
    expect(Object.keys(PAUSE_EN.unit)).toEqual(Object.keys(PAUSE_UNIT_JA));
    const w = raidWorld(4, 2, 'auto', 1);
    w.boats[0]!.afloat = false;
    w.ships[2]!.sinking = true;
    const c = Object.fromEntries(raidCells(w).map((q) => [q.id, q]));
    expect([c['escorts']!.value, c['escorts']!.unit, c['boats']!.value, c['boats']!.unit, c['allies']!.value]).toEqual([String(w.ships.length - 2), `/ ${w.ships.length - 1} 隻`, '11', '/ 12 隻', '2']);
    expect(raidCells(raidWorld(1, 0, 'auto', 1)).some((q) => q.id === 'allies')).toBe(false); // 友軍艦のいない夜は升ごと出さない
  });
});

describe('海図と戦況図', () => {
  it('任務の海図: 自艇は今の位置・敵の来る方角と、見えていない敵・動いて古くなる味方は無い・見えている敵だけ菱形・輪は HUD の「見つかる距離」', () => {
    for (const id of IDS) {
      const s = buildWorldSetup(gameData, id, { sortie: directSortie(id, 3, 'none', false, false), hard: false });
      const h = s.mission.returnPoint;
      const unseen = pauseChart(s, full({ enemySighted: false }), chartNames(s));
      expect(unseen.model.start).toEqual({ x: h.x - 100, y: h.y + 200, deg: 45 });
      expect(unseen.model.enemies).toEqual([]);
      expect(unseen.model.rings).toEqual([{ r: 600, kind: 'cruise' }]);
      expect(unseen.contacts).toEqual([]);
      expect(unseen.model.marks.some((k) => k.kind === 'squad' || k.kind === 'ally'), id).toBe(false);
      expect(pauseChart(s, full({ enemySighted: true }), chartNames(s)).contacts).toEqual([{ kind: 'enemy', x: h.x + 400, y: h.y + 200 }]);
    }
    // 中身の出どころは出撃準備の海図とテレメトリだけ（機雷・沿岸砲・敵の点を読まない）
    const code = src('ui/pause-chart-model.ts').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/mines|shoreBatter|storm|starts|enemyFrom|radar/);
  });
  it('殴り込みの戦況図: どの幅でも世界の点が枠の内・旗艦 1 つ・乗っている隊は琥珀・番号どうしが重ならない（8 隊が集まる出発点でも）', () => {
    for (const stage of [1, 10, 18]) {
      const w = raidWorld(8, 4, 'auto', 1, buildRaidSetup(gameData, stage));
      for (const W of [1280, 1560]) {
        const c = pauseChartRect(W, true);
        const m = raidPauseMap(w, 2, c.w, c.h);
        const of = (k: string) => m.marks.filter((q) => q.kind === k);
        expect([of('flag').length, of('enemy').length, of('ally').length]).toEqual([1, w.ships.length - 1, w.allies.length]);
        expect(of('own').filter((q) => q.label !== '').map((q) => q.label)).toEqual(['3']);
        const nums = m.marks.filter((q) => q.label !== '');
        expect(nums.length).toBe(8);
        for (const q of m.marks) expect(q.x >= 0 && q.x <= c.w && q.y >= 0 && q.y <= c.h, `${stage} ${q.kind}`).toBe(true);
        nums.forEach((a, i) => nums.slice(i + 1).forEach((b) => expect(Math.hypot(a.lx - b.lx, a.ly - b.ly), `${stage} ${W} ${a.label}×${b.label}`).toBeGreaterThan(12)));
        const f = w.ships[RAID_FLAGSHIP]!.state;
        expect(of('flag')[0]!.x).toBeCloseTo(m.ox + f.x * m.s, 6);
      }
    }
  });
});

describe('自艇の航跡（core/track-log）', () => {
  it('進んだ間ごとに 1 点・満ちたら 1 つおきに詰めて全部の道が残る・配列は作り直さない・飛んだら始め直す', () => {
    const t = new TrackLog(16, 10, 200);
    const buf = t.xy;
    for (let x = 0; x <= 1000; x += 1) t.push(x, 5);
    expect(t.xy).toBe(buf);
    expect(t.count).toBeLessThanOrEqual(16);
    expect([t.xy[0], t.xy[1]]).toEqual([0, 5]);
    const last = t.xy[t.count * 2 - 2]!;
    expect(1000 - last).toBeLessThanOrEqual(160);
    for (let i = 1; i < t.count; i++) expect(t.xy[i * 2]!).toBeGreaterThan(t.xy[i * 2 - 2]!);
    t.push(NaN, 5);
    expect(t.xy[t.count * 2 - 2]).toBe(last);
    t.push(9000, 5);
    expect([t.count, t.xy[0]]).toEqual([1, 9000]);
  });
});

describe('配線（ソース）', () => {
  const p = src('scenes/pause-scene.ts');
  it('HUD は開く時に隠し、再開でもやめるでも戻す・下へ指を通さない・やめるは長押し・絵は閉じる時に消す', () => {
    expect(p).toContain('    this.scene.setVisible(false, this.target.hud); //');
    const leave = p.slice(p.indexOf('  private leave(quit: boolean): void {'));
    expect(leave.indexOf('    this.scene.setVisible(true, this.target.hud);\n')).toBeGreaterThan(0);
    expect(leave.indexOf('this.scene.setVisible(true')).toBeLessThan(leave.indexOf('    if (quit) {'));
    expect(p).toContain('.setInteractive();\n');
    expect(p).toContain('        holdMs: PAUSE_QUIT_HOLD_MS,');
    expect(p).toContain('      dropStoreTextures(this);\n');
    expect(p).toContain('      this.soundBtn?.destroy();\n');
    expect(p).toContain('      this.musicBtn?.destroy();\n');
  });
  it('音と曲は Title と同じ口（値も語も同じ）・開いた合図は低いボタンの音', () => {
    expect(SFX_PAUSE_OPEN).toEqual({ gain: 0.7, rate: 0.7 });
    expect([TITLE_SOUND_ON_JA, TITLE_SOUND_OFF_JA]).toEqual(['音: オン', '音: オフ']);
    for (const f of ['scenes/pause-scene.ts', 'ui/title-toggles.ts']) expect(src(f)).toContain("import { musicEnabled, setMusicEnabled, setSoundEnabled, soundEnabled } from '../systems/sfx-settings';\n");
    expect(p).toContain('    const soundTitle = (): string => (soundEnabled() ? pick(TITLE_SOUND_ON_JA, EN_TITLE.soundOn) : pick(TITLE_SOUND_OFF_JA, EN_TITLE.soundOff));\n');
  });
  it('中身は読むだけ（世界へ書くのは全体方針の setDoctrine だけ）・毎フレームの仕事は長押しの帯だけ・300 行まで', () => {
    for (const f of ['pause-mission', 'pause-raid', 'pause-parts', 'pause-status', 'pause-chart-model', 'pause-raid-map']) {
      const s = src(`ui/${f}.ts`);
      expect(s.split('\n').length - 1, f).toBeLessThanOrEqual(300);
      expect(s, f).not.toMatch(/Math\.random|\n  (?:override )?update\(|events\.on\(/);
      if (f !== 'pause-raid') expect(s, f).not.toMatch(/setDoctrine/);
    }
    expect(p).toContain('  override update(): void {\n    this.quit?.update();\n  }\n');
    const hud = src('scenes/hud-scene.ts');
    expect(hud).toContain('  private get ownX(): number { return this.home.x - this.telemetry.homeDx; }\n');
    expect(hud).toContain('    this.track.push(this.ownX, this.ownY);\n');
    expect(src('core/track-log.ts').slice(src('core/track-log.ts').indexOf('  push('))).not.toMatch(/new |\[\]/);
  });
});
