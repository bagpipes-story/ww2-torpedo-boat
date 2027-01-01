// 結果の画面（Result）の英語（v0.11.0 S3b）: 英語の組み立て（ui/result-lines-en・ui/result-body-en・ui/result-heading の resultHeadingEn・ui/dawn-lines-en の
// dawnResultLineEn・ui/arms-lines の armsResultLineEn・core/kpi-record の tallyEntriesEn・core/sortie の raidResultLineEn・ui/store-texts・ui/rescue-result）が、
// 日本語の組み立てと同じ状態で同じ行の数・同じ数（数字の多重集合）・同じ大きさと色を返し、英語の字だけで、W 1280 の画面の幅（1,232 px）に縮めても 16 px 以上か。
// 任務の固有の枝（大発 us_03・僚艇 us_01・レーダー us_04・報告 us_05・止まった艦 us_06・救助の本文 us_07・日本の任務）は S4・S5 まで日本語＝英語の字の検査から外す。
// ui-config・menu-config は DOM を読むので値は numConst で読む（tsconfig.node の型検査に入れない）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData, getScoringParams } from '../src/config/game-data';
import { HUD_FONT_HEADING_PX, HUD_FONT_STATUS_PX, HUD_FONT_STEP_PX } from '../src/config/hud-text-config';
import { RESULT_UI, resultIdentJa } from '../src/config/result-layout-config';
import { DAWN_AIR_ENEMY, DAWN_AIR_NONE, DAWN_AIR_OWN, createDawnResult, type DawnResult } from '../src/core/dawn-air';
import { FF_CHALLENGE, FF_DONE, FF_IDLE, FF_OUT_CANCELLED, FF_OUT_GAVE_UP, FF_OUT_IDENTIFIED } from '../src/core/friendly';
import { tallyEntriesEn, tallyEntriesJa } from '../src/core/kpi-record';
import type { MissionEndReason } from '../src/core/mission-flow';
import { computeScore } from '../src/core/scoring';
import { SP_OUT_BOMBED, SP_OUT_CANCELLED, SP_OUT_LOST, SP_OUT_NONE } from '../src/core/seaplane';
import { RAID_DISPERSE, RAID_STAY, directSortie, raidResultLine, raidResultLineEn, type RaidParams, type Sortie } from '../src/core/sortie';
import { KPI_EN, RESULT_BUTTONS_EN, RESULT_SCREEN_EN } from '../src/i18n/en/result';
import { STORE_NAME_EN } from '../src/i18n/en/store';
import { armsResultLineEn, armsResultLineJa } from '../src/ui/arms-lines';
import { dawnResultLine } from '../src/ui/dawn-lines';
import { dawnResultLineEn } from '../src/ui/dawn-lines-en';
import { seaplaneResultLine } from '../src/ui/hud-lines';
import type { MissionResult } from '../src/ui/mission-result';
import { rescueHeadingEn, rescueHeadingJa } from '../src/ui/rescue-result';
import { resultBodyLines } from '../src/ui/result-body';
import { resultBodyLinesEn } from '../src/ui/result-body-en';
import { REASON_LABEL, resultConditionEn, resultConditionJa, resultHeadingEn, resultHeadingJa } from '../src/ui/result-heading';
import { resultHeadLineJa, resultPointsLineJa, resultScoreLineJa } from '../src/ui/result-lines';
import { resultFriendlyLineEn, resultHeadLineEn, resultPointsLineEn, resultScoreLineEn, resultShipsEn, seaplaneResultLineEn } from '../src/ui/result-lines-en';
import type { ArmsResult } from '../src/ui/result-types';
import { rewardResultEn, storeResultPartEn, storeResultPartJa } from '../src/ui/store-texts';
import { missionScoreInput } from '../src/systems/mission-score';
import { recordKpi } from '../src/systems/kpi-storage';
import { setLang } from '../src/i18n/lang';
import { LD_DONE } from '../src/core/landing';
import { missionAchieveEn } from '../src/config/briefing-data';
import { textWidthPx } from './pt-ui-kit';
import { resultTailLinesEn, resultTailLinesJa } from './result-nights-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`(?:export )?const ${name} = ([\\d.]+);`).exec(src(file))![1]);
/** 英語の字（ASCII と · × — → ← − ✓ ° NBSP） */
const ALLOWED = /^[\x20-\x7e·×—→←−✓°\u00a0\n]*$/;
const digits = (s: string): string[] => (s.match(/\d+/g) ?? []).sort();
/** NBSP を空白に（期待の文を読みやすく書く） */
const sp = (s: string): string => s.replace(/\u00a0/g, ' ');
/** W 1280 の Result の行の幅（scene の maxW＝GAME_WIDTH − 2 × HUD_MARGIN） */
const MAX_W = 1280 - 2 * numConst('config/game-config.ts', 'HUD_MARGIN');
/** 見出しの行の字（前の版の結果の画面の大きさ。今の画面は ui/result-doc が切って大きく置く＝tests/result-*） */
const HEAD_PX = 44;
/** scene の line(): 幅を超えれば作る時に縮める＝縮めた後の字の大きさ */
const shownPx = (s: string, px: number): number => px * Math.min(1, MAX_W / textWidthPx(s, px));
const expectEn = (s: string, px: number): void => {
  expect(s, s).toMatch(ALLOWED);
  expect(shownPx(s, px), `${s}（${px} px）`).toBeGreaterThanOrEqual(16);
};

const SORTIE: Sortie = directSortie('us_02', 1, 'none');
const dawn0 = (o: Partial<DawnResult> = {}): DawnResult => ({ ...createDawnResult(), ...o });
/** 魚雷の任務の中立の材料（us_02 の形。任務の固有の鍵なし） */
function mr(o: Partial<MissionResult> = {}): MissionResult {
  return {
    reason: 'returned', missionType: 'intercept_destroyer', shots: [], bands: [], kpi: null, hits: 0, duds: 0, misses: 0, capacity: 4, destroyerSunk: false, shipsSunk: 0, shipsTotal: 1,
    transportEnabled: false, transportSunk: false, returned: true, elapsedS: 612.4, seed: 1, hpLeft: 100, hpMax: 100, fuelLeftPct: 64, fuelAtFirstLaunchPct: 88, ringDistM: 0,
    friendlyEnabled: false, friendlyPhase: FF_IDLE, friendlyOutcome: 0, friendlyPasses: 0, friendlyReactS: NaN, friendlyPeriodS: 6,
    crewAlive: 12, crewTotal: 12, crewTurnFactor: 1, crewAccelFactor: 1, extinguishHoldS: 1,
    stormEnabled: false, stormSafeKt: 18, stormInsideS: 0, stormOverS: 0, stormMeanKt: NaN, stormSlams: 0, stormSlamDamage: 0,
    seaplaneEnabled: false, seaplanePhase: 0, seaplaneOutcome: SP_OUT_NONE, seaplaneAttacked: false, seaplaneSorties: 0, seaplaneLost: 0, seaplaneSlowReactS: NaN, seaplaneFlareLitS: 0, seaplaneShellsUnderFlare: 0, seaplaneBombs: 0, seaplaneBombHits: 0, seaplaneDodgeS: [],
    objectiveDone: true, hunt: null, escort: null, pt: null, convoy: null, engine: null, gunboat: null, detections: 0, sortie: SORTIE, raidLine: '', dawn: dawn0(), patrol: null,
    ...o,
  } as MissionResult;
}
const SP = getScoringParams(gameData);
const score = (r: MissionResult) => computeScore(missionScoreInput(r), SP);

const REASONS = Object.keys(REASON_LABEL) as MissionEndReason[];

describe('見出し（44 px）と未達の条件の行', () => {
  it('理由・達成・夜明けの尾・ハード・史実・退避と止まった艦の言い換え・カスタムの全部で英語の字だけ・同じ数・16 px 以上', () => {
    for (const reason of REASONS) for (const achieved of [true, false]) for (const sfx of [NaN, 123]) for (const hard of [false, true]) for (const hist of [false, true]) {
      for (const [evac, anchor] of [[false, false], [true, false], [false, true]] as const) {
        const ja = resultHeadingJa(achieved, reason, sfx, hard, hist, evac, anchor);
        const en = resultHeadingEn(achieved, reason, sfx, hard, hist, evac, anchor);
        expectEn(`${en} (Custom)`, HEAD_PX);
        expect(digits(en), en).toEqual(digits(ja));
      }
    }
  });
  it('言い換え: 退避（jp_03）と止まった艦（us_06）は日本語と同じ理由だけ替え、ほかは REASON の文のまま', () => {
    const en = (reason: MissionEndReason, evac: boolean, anchor: boolean): string => sp(resultHeadingEn(false, reason, NaN, false, false, evac, anchor));
    expect(en('returned', true, false)).toBe('Mission incomplete — Took cover');
    expect(en('air_strike', true, false)).toBe('Mission incomplete — Sunk in the air raid');
    expect(en('destroyed', true, false)).toBe('Mission incomplete — Sunk by fire');
    expect(en('storm', true, false)).toBe('Mission incomplete — Sunk by heavy seas (hull broken)');
    expect(en('rammed', false, true)).toBe('Mission incomplete — Collided with an enemy ship');
    expect(en('destroyed', false, true)).toBe('Mission incomplete — Sunk by gunfire');
    expect(sp(resultHeadingEn(true, 'air_strike', 12.4, false, false, true))).toBe('Mission complete — Sunk in the air raid (raid +12 s)');
    expect(sp(resultHeadingEn(true, 'returned', 12.6, true, true))).toBe('Mission complete — Returned home (dawn +13 s) (Hard) (Hist.)');
  });
  it('救助の任務（us_07）の言い換え（救助成功・届かず・S ボートの掃射）も英語', () => {
    const rescue = { delivered: 37, objective: 40 } as never;
    for (const [reason, done, pt] of [['returned', true, null], ['returned', false, null], ['pt_fire', false, { enemyId: 'de_sboat_enemy' }], ['mine', false, null]] as const) {
      const m = mr({ reason: reason as MissionEndReason, returned: reason === 'returned', objectiveDone: done, pt: pt as never, dawn: dawn0({ reached: true, caughtOutside: true, daylightS: 45 }) });
      const ja = rescueHeadingJa(m, rescue, true);
      const en = rescueHeadingEn(m, rescue, true);
      expectEn(en, HEAD_PX);
      expect(digits(en), en).toEqual(digits(ja));
    }
    expect(rescueHeadingEn(mr({ reason: 'pt_fire', returned: false, objectiveDone: false, pt: { enemyId: 'de_sboat_enemy' } as never }), { delivered: 1, objective: 40 } as never, false)).toContain('S-boats');
  });
  it('達成の条件の行は Briefing の Success の文（13 任務 × ノーマル・ハード）', () => {
    for (const m of gameData.missionsSeed.missions) for (const hard of [false, true]) {
      const en = resultConditionEn(missionAchieveEn(gameData, m.id, hard));
      expectEn(en, HUD_FONT_HEADING_PX);
      expect(en.startsWith('Required: ')).toBe(true);
    }
    expect([resultConditionEn(''), resultConditionJa('')]).toEqual(['', '']);
  });
  it('見出しの 1 行（resultHeadLineEn）はカスタムの印を後ろに付ける', () => {
    expect(sp(resultHeadLineEn(mr({ sortie: { ...SORTIE, custom: {} as never } }), true, false))).toBe('Mission complete — Returned home (Custom)');
    expect(sp(resultHeadLineEn(mr(), false, true))).toBe('Mission incomplete — Returned home (Hard)');
    expect(resultHeadLineJa(mr(), false, true)).toBe('任務未達 — 帰投した（ハード）');
  });
});

describe('スコア（44 px）と得点の内訳（20 px）', () => {
  const store = { credited: 12345, granted: 3000, total: 1234567, saved: false, rewards: ['crew_veteran'] };
  it('スコアの行とストアの点（開店・保存できず）', () => {
    for (const st of [undefined, store, { ...store, granted: 0, saved: true }]) {
      const r = mr(st ? { store: st } : {});
      const en = resultScoreLineEn(r, score(r));
      expectEn(en, HEAD_PX);
      expect(digits(en), en).toEqual(digits(resultScoreLineJa(r, score(r))));
    }
    expect(sp(storeResultPartEn(store))).toBe(' · Store +12,345 · opening bonus +3,000 (total 1,234,567 pts, not saved)');
    expect(digits(storeResultPartEn(store))).toEqual(digits(storeResultPartJa(store)));
  });
  it('得点の内訳: 魚雷の任務・輸送船・報告・僚艇・大発・米PT（上陸・揚陸・救助・撃沈）・哨戒機・夜明けの後（×0.9・回避 0）で同じ数', () => {
    // 任務の種類は scoring.json の本当の型（回避の点のある escort_vip・patrol_and_evade を含む）・撃沈と上陸と揚陸と救助の数は本当の欄
    const pt = (gunEnabled: boolean, sunk: number, enemyId = 'us_pt_enemy'): never => ({ gunEnabled, sunk, enemyId }) as never;
    const shapes: Partial<MissionResult>[] = [
      {}, { transportEnabled: true, transportSunk: true }, { missionType: 'recon_and_attack', recon: { shipKills: [{ enemyId: 'ijn_battleship_fuso', count: 1 }] } as never },
      { missionType: 'escort_vip', escort: {} as never }, { missionType: 'escort_vip', escort: {} as never, detections: 2 },
      { missionType: 'barge_hunt', hunt: { sunk: 4, enemyId: 'daihatsu_barge' } as never },
      { missionType: 'patrol_and_evade', pt: pt(true, 1) }, { missionType: 'patrol_and_evade', pt: pt(false, 0), detections: 3 },
      { missionType: 'escort_convoy', pt: pt(false, 0), convoy: { arrived: 2 } as never }, { missionType: 'escort_convoy', pt: pt(true, 1), landing: { phase: LD_DONE } as never },
      { missionType: 'rescue', pt: pt(true, 1, 'de_sboat_enemy'), rescue: { delivered: 37 } as never }, { missionType: 'patrol_and_evade', patrol: {} as never },
      { missionType: 'attack_and_survive' },
    ];
    for (const s of shapes) for (const caught of [false, true]) {
      const r = mr({ ...s, dawn: dawn0({ reached: caught, caughtOutside: caught, daylightS: 30 }) });
      const sc = score(r);
      const en = resultPointsLineEn(r, sc, SP);
      const ja = resultPointsLineJa(r, sc, SP);
      expectEn(en, HUD_FONT_HEADING_PX);
      expect(en + ja, en).not.toContain('NaN');
      expect(digits(en), en).toEqual(digits(ja));
      expect(en.startsWith('Home ')).toBe(true);
      expect(en.includes('Evasion'), en).toBe(ja.includes('回避'));
    }
    // 回避の点が夜明けだけで 0（帰投・達成・見つからず・夜明けに輪の外）＝「Evasion 0 (after dawn)」
    const lost = mr({ missionType: 'escort_vip', escort: {} as never, dawn: dawn0({ reached: true, caughtOutside: true, daylightS: 30 }) });
    expect(sp(resultPointsLineEn(lost, score(lost), SP))).toContain('Evasion 0 (after dawn)');
    expect(resultPointsLineJa(lost, score(lost), SP)).toContain('回避 0（夜明け後）');
  });
  it('ご褒美の行（store.json の品の名は全部が表に）', () => {
    for (const it of gameData.store.items) expect(STORE_NAME_EN[it.id], it.id).toMatch(/^[\x20-\x7e]+$/);
    expect(rewardResultEn(['crew_veteran'])).toBe('Reward received: Veteran crew');
  });
});

describe('得点の後の節の行（20 px）', () => {
  const variants: Partial<MissionResult>[] = [
    {},
    // 撃沈 1/2 と輸送船（退いた）・燃料と秒の一番長い形（W 1280 の 16 px の境）
    { shipsTotal: 2, shipsSunk: 1, transportEnabled: true, dawn: dawn0({ transportWithdrawn: true }), hpLeft: 100, fuelLeftPct: 100, fuelAtFirstLaunchPct: 100, elapsedS: 1234 },
    { shipsTotal: 7, shipsSunk: 3, recon: undefined },
    { reason: 'destroyed', returned: false, objectiveDone: false, ringDistM: 1234, hpLeft: 0, crewAlive: 0 },
    { reason: 'rammed', returned: false, objectiveDone: false, ringDistM: 0, hpLeft: 0 },
    { reason: 'cleared', returned: true },
    { crewAlive: 7, crewTurnFactor: 0.8, crewAccelFactor: 0.7, extinguishHoldS: 1.42, hpLeft: 41 },
    { crewAlive: 5, crewTurnFactor: 0.75, crewAccelFactor: 0.75, extinguishHoldS: 1.5, hpLeft: 20 },
    { stormEnabled: true, stormInsideS: 0 },
    { stormEnabled: true, stormInsideS: 123.4, stormOverS: 45.6, stormMeanKt: 21.4, stormSlams: 12, stormSlamDamage: 34.2 },
    { stormEnabled: true, stormInsideS: 3.2, stormOverS: 0, stormMeanKt: 9, stormSlams: 1, stormSlamDamage: 5 },
    ...[[FF_IDLE, 0, 0], [FF_DONE, FF_OUT_IDENTIFIED, 0], [FF_DONE, FF_OUT_IDENTIFIED, 2], [FF_DONE, FF_OUT_GAVE_UP, 3], [FF_CHALLENGE, FF_OUT_CANCELLED, 1]].map(([phase, out, n]) => ({ friendlyEnabled: true, friendlyPhase: phase!, friendlyOutcome: out!, friendlyPasses: n!, friendlyReactS: 3.45 })),
    { raidLine: 'Before sortie: no air raid' },
  ];
  it('状況の行・時の行・味方機・乗員・暴風・帰投地点まで: 同じ行の数・同じ数・英語の字だけ・16 px 以上', () => {
    for (const v of variants) {
      const r = mr(v);
      const sc = score(r);
      const ja = resultTailLinesJa({ ...r, raidLine: r.raidLine === '' ? '' : '出撃前: 空襲なし' }, sc, SP);
      const en = resultTailLinesEn(r, sc, SP);
      expect(en.length, JSON.stringify(v)).toBe(ja.length);
      en.forEach((l, i) => {
        expectEn(l, HUD_FONT_HEADING_PX);
        expect(digits(l), l).toEqual(digits(ja[i]!));
      });
    }
  });
  it('艦の頭: 1 隻は撃沈・退いた・健在、複数は撃沈 N/M（報告の任務は Fleet）', () => {
    const base = { shipsTotal: 1, shipsSunk: 0, transportEnabled: true, transportSunk: false, dawn: dawn0(), recon: undefined };
    expect(resultShipsEn(base)).toBe('Destroyer: afloat · Transport: afloat');
    expect(resultShipsEn({ ...base, shipsSunk: 1, transportSunk: true })).toBe('Destroyer: sunk · Transport: sunk');
    expect(resultShipsEn({ ...base, dawn: dawn0({ shipsWithdrawn: 1, transportWithdrawn: true }) })).toBe('Destroyer: withdrew · Transport: withdrew');
    expect(resultShipsEn({ ...base, shipsTotal: 7, shipsSunk: 2, transportEnabled: false, recon: {} as never })).toBe('Fleet: 2/7 sunk');
  });
  it('味方機の行: 枝ごとの文（数の同じ枝の取り違えも見る）', () => {
    const f = (phase: number, out: number, n: number): string => sp(resultFriendlyLineEn({ friendlyPhase: phase, friendlyOutcome: out, friendlyPasses: n, friendlyReactS: 3.45, friendlyPeriodS: 6 }));
    expect(f(FF_IDLE, 0, 0)).toBe('Friendly plane: never came');
    expect(f(FF_DONE, FF_OUT_IDENTIFIED, 2)).toBe('Friendly plane: friendly fire 2× → ID 3.5 s (window 6 s)');
    expect(f(FF_DONE, FF_OUT_IDENTIFIED, 0)).toBe('Friendly plane: ID 3.5 s (window 6 s)');
    expect(f(FF_DONE, FF_OUT_GAVE_UP, 3)).toBe('Friendly plane: friendly fire 3× (no ID)');
    expect(f(FF_CHALLENGE, FF_OUT_CANCELLED, 3)).toBe('Friendly plane: ended mid-ID (friendly fire 3×)');
  });
  it('暴風・乗員・帰投地点まで: 枝ごとの文', () => {
    // 状況の行（頭 Destroyer）と夜明けの行（帰投なら Back home …）を除いた行
    const tail = (o: Partial<MissionResult>): string[] => { const r = mr(o); return resultTailLinesEn(r, score(r), SP).map(sp).filter((l) => !/^(Destroyer|Back home)/.test(l)); };
    expect(tail({ stormEnabled: true, stormInsideS: 0 })).toEqual(['Storm: never entered']);
    expect(tail({ stormEnabled: true, stormInsideS: 123.4, stormOverS: 45.6, stormMeanKt: 21.4, stormSlams: 12, stormSlamDamage: 34.2 })).toEqual(['Storm: inside 123.4 s (over 18 kt for 45.6 s) · mean 21 kt · 12 slams (HP −34)']);
    expect(tail({ stormEnabled: true, stormInsideS: 3.2, stormOverS: 0, stormMeanKt: 9, stormSlams: 0, stormSlamDamage: 0 })).toEqual(['Storm: inside 3.2 s (over 18 kt for 0.0 s) · mean 9 kt · 0 slams']);
    expect(tail({ crewAlive: 7, crewTurnFactor: 0.8, crewAccelFactor: 0.7, extinguishHoldS: 1.42, hpLeft: 41 })).toEqual(['Crew 5 casualties: turn −20% · accel −30% · douse 1.4 s']);
    expect(tail({ crewAlive: 1, crewTotal: 12, crewTurnFactor: 0.75, crewAccelFactor: 0.75, extinguishHoldS: 1.5, hpLeft: 5 })).toEqual(['Crew 11 casualties: turn & accel −25% · douse 1.5 s · home pts ×0.5 (half crew or fewer)']);
    expect(tail({ reason: 'destroyed', returned: false, objectiveDone: false, ringDistM: 1234, hpLeft: 0 })).toEqual(['1300 m short of the home point']);
    expect(tail({ reason: 'rammed', returned: false, objectiveDone: false, ringDistM: 0, hpLeft: 0 })).toEqual(['Sank inside the home ring (awaiting torpedoes)']);
    const r = mr({ shipsTotal: 2, shipsSunk: 1, transportEnabled: true, dawn: dawn0({ transportWithdrawn: true }), elapsedS: 1234, fuelLeftPct: 100, fuelAtFirstLaunchPct: 100 });
    expect(sp(resultTailLinesEn(r, score(r), SP)[0]!)).toBe('Destroyers: 1/2 sunk · Transport: withdrew   Home: yes   HP 100/100   Crew 12/12   Fuel 100% (100% at first launch)   1234 s');
    const ev = mr({ evac: {} as never, reason: 'returned' });
    expect(resultTailLinesEn({ ...ev, evac: undefined }, score(ev), SP)[0]!.startsWith('Destroyer: afloat   Home: yes')).toBe(true);
  });
});

describe('敵の水上機の行（20 px）', () => {
  const sp = (o: Partial<MissionResult>): MissionResult => mr({ seaplaneEnabled: true, ...o });
  const shapes: Partial<MissionResult>[] = [
    { seaplaneSorties: 0 },
    { seaplaneSorties: 2, seaplaneLost: 2, seaplaneSlowReactS: 3.21, seaplaneOutcome: SP_OUT_LOST },
    { seaplaneSorties: 1, seaplaneLost: 1, seaplaneSlowReactS: NaN, seaplaneOutcome: SP_OUT_LOST },
    { seaplaneSorties: 3, seaplaneLost: 0, seaplaneOutcome: SP_OUT_NONE },
    { seaplaneSorties: 2, seaplaneLost: 1, seaplaneSlowReactS: 2.5, seaplaneOutcome: SP_OUT_BOMBED, seaplaneFlareLitS: 12.34, seaplaneShellsUnderFlare: 14, seaplaneBombs: 2, seaplaneBombHits: 1, seaplaneDodgeS: [1.2, NaN] },
    // 1 夜に複数回の攻撃（us_06）・途中で終わった攻撃・撃墜
    { seaplaneSorties: 4, seaplaneLost: 2, seaplaneSlowReactS: 3.2, seaplaneOutcome: SP_OUT_BOMBED, seaplaneAttacks: 2, seaplaneAttacked: true, seaplaneFlareLitS: 23.4, seaplaneShellsUnderFlare: 24, seaplaneBombs: 4, seaplaneBombHits: 1, seaplaneDodgeS: [1.2, NaN, 0.8, 2.1] },
    { seaplaneSorties: 1, seaplaneAttacked: true, seaplaneOutcome: SP_OUT_CANCELLED, seaplaneBombs: 1, seaplaneBombHits: 0 },
    { seaplaneSorties: 1, seaplaneLost: 1, seaplaneSlowReactS: 4.4, seaplaneDowned: true, seaplaneBombs: 0, seaplaneBombHits: 0 },
  ];
  it('どの形も同じ数・英語の字だけ・16 px 以上', () => {
    for (const s of shapes) {
      const r = sp(s);
      const en = seaplaneResultLineEn(r);
      expectEn(en, HUD_FONT_HEADING_PX);
      expect(digits(en), en).toEqual(digits(seaplaneResultLine(r)));
    }
  });
  it('枝ごとの文（来ず・接近だけ・撃墜・途中で終了・攻撃の回数）', () => {
    const en = (s: Partial<MissionResult>): string => seaplaneResultLineEn(sp(s)).replace(/\u00a0/g, ' ');
    expect(en(shapes[0]!)).toBe('Plane: never came');
    expect(en(shapes[1]!)).toBe('Plane: 2 approaches · evaded 2× (3.2 s to slow)');
    expect(en(shapes[2]!)).toBe('Plane: 1 approach · evaded 1× (already quiet)');
    expect(en(shapes[3]!)).toBe('Plane: 3 approaches · evaded 0×');
    expect(en(shapes[4]!)).toBe('Plane: evaded 1× (2.5 s to slow) → flare 12.3 s · 14 shells · 2 bombs, 1 hit · turns 1.2/— s');
    expect(en(shapes[5]!)).toBe('Plane: evaded 2× (3.2 s to slow) → 2 attacks +1 partial · flare 23.4 s · 24 shells · 4 bombs, 1 hit · turns 1.2/—/0.8/2.1 s');
    expect(en(shapes[6]!)).toBe('Plane: ended mid-attack (1 bomb, 0 hits)');
    expect(en(shapes[7]!)).toBe('Plane: evaded 1× (4.4 s to slow) → shot down (0 bombs, 0 hits)');
  });
});

describe('夜明けの行（20 px）', () => {
  const strike = (o: Record<string, unknown> = {}) => ({ waves: 4, bombs: 16, bombsAtEscort: 0, hitsPlayer: 3, hitsEscort: 0, vip: false, dodgeS: [1.2, NaN, 0.8, 2.0, 1.1, NaN, 0.9, 1.4, 3.3], ...o }) as never;
  const labels = gameData.missionsSeed.missions.map((m) => (m as unknown as { dawn_air?: { label_ja?: string } }).dawn_air?.label_ja).filter((x): x is string => typeof x === 'string');
  it('13 任務の空の文を読めている（dawn_air は任務の頭）', () => {
    expect(labels).toHaveLength(13);
  });
  it('枝ごとの文（前に帰投・前に敵艦隊なし・敵機は来ない・空襲・要人の内訳・退いた敵）', () => {
    const en = (d: DawnResult, ret: boolean, cleared = false): string => (dawnResultLineEn(d, ret, cleared) ?? '').replace(/\u00a0/g, ' ');
    expect(en(dawn0({ timeLeftAtEndS: 41.2 }), true)).toBe('Back home 42 s before dawn');
    expect(en(dawn0({ timeLeftAtEndS: 41.2 }), true, true)).toBe('Enemy fleet gone 42 s before dawn');
    expect(en(dawn0({ timeLeftAtEndS: 41.2, shipsWithdrawn: 2, transportWithdrawn: true, retireJa: '北西', bargesHidden: 3 }), true)).toBe('Back home 42 s before dawn · 2 destroyers + transport withdrew northwest · 3 barges hid ashore');
    expect(en(dawn0({ timeLeftAtEndS: 1, transportWithdrawn: true, retireJa: '北' }), true)).toBe('Back home 1 s before dawn · transport withdrew north');
    expect(en(dawn0({ reached: true, caughtOutside: true, daylightS: 123.4, air: DAWN_AIR_OWN, labelJa: '昼の空は味方（ヘンダーソン基地）' }), true)).toBe('Dawn +123 s · Friendly skies by day (Henderson Field) (no enemy planes)');
    expect(en(dawn0({ reached: true, caughtOutside: true, daylightS: 123.4, air: DAWN_AIR_ENEMY, strike: strike({ dodgeS: [1.2, NaN] }) }), true)).toBe('Dawn +123 s · Raid: 4 waves · 16 bombs · 3 hits · turns 1.2/— s');
    expect(en(dawn0({ reached: true, caughtOutside: true, daylightS: 9.6, air: DAWN_AIR_ENEMY, strike: strike({ vip: true, bombsAtEscort: 4, hitsEscort: 2, dodgeS: [] }) }), false)).toBe('Dawn +10 s · Raid: 4 waves · 16 bombs (you 12, VIP boat 4) · hits: you 3, VIP boat 2');
  });
  it('夜明け前の帰投・敵機の来ない夜明け（13 任務の空の文）・空襲（要人の任務の内訳）・退いた敵の尾: 同じ数・16 px 以上', () => {
    const shapes: [DawnResult, boolean, boolean][] = [
      [dawn0({ timeLeftAtEndS: 41.2 }), true, false],
      [dawn0({ timeLeftAtEndS: 41.2 }), true, true],
      [dawn0({ timeLeftAtEndS: 41.2, shipsWithdrawn: 2, transportWithdrawn: true, retireJa: '北西', bargesHidden: 3 }), true, false],
      [dawn0(), false, false],
      ...labels.map((labelJa): [DawnResult, boolean, boolean] => [dawn0({ reached: true, caughtOutside: true, daylightS: 123.4, air: DAWN_AIR_OWN, labelJa, shipsWithdrawn: 2, retireJa: '北', transportWithdrawn: true }), true, false]),
      [dawn0({ reached: true, caughtOutside: true, daylightS: 123.4, air: DAWN_AIR_NONE, labelJa: labels[0] }), false, false],
      [dawn0({ reached: true, caughtOutside: true, daylightS: 123.4, air: DAWN_AIR_ENEMY, strike: strike() }), true, false],
      // us_04・us_06（敵の制空下で退く艦のある任務）: 空襲 ＋ 退いた駆逐艦の尾
      [dawn0({ reached: true, caughtOutside: true, daylightS: 123.4, air: DAWN_AIR_ENEMY, strike: strike(), shipsWithdrawn: 2, retireJa: '北西' }), true, false],
      // 要人脱出（us_01）: 自艇と僚艇の内訳
      [dawn0({ reached: true, caughtOutside: true, daylightS: 123.4, air: DAWN_AIR_ENEMY, strike: strike({ vip: true, bombsAtEscort: 4, hitsEscort: 2 }) }), false, false],
    ];
    for (const [d, ret, cleared] of shapes) {
      const ja = dawnResultLine(d, ret, cleared);
      const en = dawnResultLineEn(d, ret, cleared);
      expect(en === null, JSON.stringify(d)).toBe(ja === null);
      if (en === null) continue;
      expectEn(en, HUD_FONT_HEADING_PX);
      expect(digits(en), en).toEqual(digits(ja!));
    }
  });
});

describe('出撃前の空襲の行（core/sortie の raidResultLine）', () => {
  const p: RaidParams = { chance: 0.3, disperseFuelFactor: 0.7, stayHitChance: 0.4, stayHitDamage: 20, stayHitFire: true } as RaidParams;
  it('空襲なし・分散・残って被弾なし・至近弾（火災の秒・火災のまま）: 同じ数・英語の字だけ', () => {
    const s0 = directSortie('us_02', 1, 'none');
    const cases: [Sortie, RaidParams | null, number][] = [
      [s0, null, NaN], [{ ...s0, raid: false }, p, NaN], [{ ...s0, raid: true, choice: RAID_DISPERSE }, p, NaN], [{ ...s0, raid: true, choice: RAID_STAY, stayHit: false }, p, NaN],
      [{ ...s0, raid: true, choice: RAID_STAY, stayHit: true }, p, 12.34], [{ ...s0, raid: true, choice: RAID_STAY, stayHit: true }, p, NaN], [{ ...s0, raid: true, choice: RAID_STAY, stayHit: true }, { ...p, stayHitFire: false }, NaN],
    ];
    for (const [s, q, f] of cases) {
      const ja = raidResultLine(s, q, f);
      const en = raidResultLineEn(s, q, f);
      expect(en === '', en).toBe(ja === '');
      expectEn(en, HUD_FONT_HEADING_PX);
      expect(digits(en), en).toEqual(digits(ja));
    }
  });
});

describe('本文（魚雷の枝・通算・兵装）', () => {
  const bands = gameData.hitRateModel.kpi_by_range;
  const tally = { shots: bands.map((_, i) => (i === 2 ? 0 : 123 + i)), hits: bands.map((_, i) => (i === 2 ? 0 : 45 + i)) };
  it('通算の帯の文（tallyEntriesEn）: 同じ数・英語の字だけ', () => {
    const ja = tallyEntriesJa(tally, bands);
    const en = tallyEntriesEn(tally, bands);
    en.forEach((s, i) => {
      expect(s, s).toMatch(ALLOWED);
      expect(digits(s), s).toEqual(digits(ja[i]!));
    });
    expect(en[2]).toBe(KPI_EN.none);
  });
  it('魚雷の枝: 行の数・大きさ・色・節の間は日本語と同じ。字は英語だけで 16 px 以上（通算あり・史実・カスタム・キャンペーンの注・敵の銃撃で爆発した魚雷・兵装の 1 行）', () => {
    const bandRows = bands.map((b, i) => ({ band: b.band, shots: [3, 0, 2, 1, 4][i] ?? 0, hits: [2, 0, 1, 0, 1][i] ?? 0, duds: [1, 0, 0, 1, 0][i] ?? 0 }));
    const arms: ArmsResult = { shipRounds: 1234, shipHits: 56, aaRounds: 345, downs: 2, downsSeaplane: 1, downsSortie: 0, blindTorpedoes: 2, blindKind: 'noship', transportGunHits: 7, transportGunSunk: true } as ArmsResult;
    const shapes: Partial<MissionResult>[] = [
      { kpi: { byBand: tallyEntriesJa(tally, bands), legend: '通算' } },
      { sortie: { ...SORTIE, historical: true } },
      { sortie: { ...SORTIE, custom: {} as never } },
      {},
      { torpedoDefense: { destroyed: 3 }, arms },
      { shots: [], bands: bands.map((b) => ({ band: b.band, shots: 0, hits: 0, duds: 0 })) },
    ];
    for (const s of shapes) {
      const r = { ...mr({ shots: new Array(10).fill({}), bands: bandRows, hits: 4, duds: 2, misses: 6, capacity: 12, ...s }) };
      const ja = resultBodyLines(r, false);
      const rEn = r.kpi ? { ...r, kpi: { byBand: tallyEntriesEn(tally, bands), legend: KPI_EN.legend(6, 1234, 3, 20, false) } } : r;
      const en = resultBodyLinesEn(rEn, false);
      expect(en.map((l) => [l.px, l.color, l.sectionAfter]), JSON.stringify(s)).toEqual(ja.map((l) => [l.px, l.color, l.sectionAfter]));
      en.forEach((l, i) => {
        expectEn(l.text, l.px);
        if (l !== en.find((x) => x.text.startsWith('Total ='))) expect(digits(l.text), l.text).toEqual(digits(ja[i]!.text));
      });
    }
  });
  it('任務の固有の枝（大発の例）は v0.11.0 S5 から英語（同じ行の数・大きさ・節）で、兵装の 1 行も英語', () => {
    const hunt = { enemyId: 'daihatsu_barge', total: 6, sunk: 4, beached: 1, quota: 3, shots: 120, hits: 30, firstShotM: 812, firstShotBand: 'cruise', firstDetectM: 640, flashFirst: false, killMinM: 120, killMaxM: 540, mgHits: 3, mgDamage: 12, batteryEnabled: true, batteryInArcS: 34, batteryShots: 6, batteryHits: 1, batteryDamage: 20 };
    const arms = { shipRounds: 0, shipHits: 0, aaRounds: 99, downs: 1, downsSeaplane: 0, downsSortie: 0, blindTorpedoes: 1, blindKind: 'barge' } as unknown as ArmsResult;
    const r = mr({ missionType: 'barge_hunt', hunt: hunt as never, arms });
    const ja = resultBodyLines(r, false);
    const en = resultBodyLinesEn(r, false);
    expect(en.map((l) => [l.px, l.color, l.sectionAfter])).toEqual(ja.map((l) => [l.px, l.color, l.sectionAfter]));
    expect(sp(en[0]!.text)).toBe('Barges destroyed 4 / 6 (quota 3 · landed 1)');
    expect(sp(en[en.length - 1]!.text)).toBe('AA 99 rounds, 1 down · 1 torpedo');
    expect(en[en.length - 1]!.px).toBe(ja[ja.length - 1]!.px);
  });
  it('通算の命中率の文は任務の終わりの言語で作る（systems/kpi-storage の recordKpi。英語は Total・凡例の数の順）', () => {
    try {
      setLang('en');
      const k = recordKpi(gameData, []);
      const m = gameData.hitRateModel.kpi_measurement;
      expect(k.byBand.every((s) => s === KPI_EN.none)).toBe(true);
      expect(sp(k.legend)).toBe(`Total = all well-aimed shots (lead within ${m.aimed_lead_error_deg_max}°) · 0 in all (+0 tonight) · judged at ${m.min_shots_per_band_before_tuning} per band`);
      setLang('ja');
      const j = recordKpi(gameData, []);
      expect(j.byBand.every((s) => s === '通算 0 本')).toBe(true);
      expect(j.legend.startsWith('通算 = 正しく狙った 1 本')).toBe(true);
    } finally {
      setLang('ja');
    }
  });
  it('兵装の 1 行: 艦へ（効かない／輸送船・砲で撃沈）・対空（水上機・哨戒機の内訳）・狙う艦の無い魚雷で同じ数', () => {
    const base: ArmsResult = { shipRounds: 0, shipHits: 0, aaRounds: 0, downs: 0, downsSeaplane: 0, downsSortie: 0, blindTorpedoes: 0, blindKind: 'noship' } as ArmsResult;
    const shapes: Partial<ArmsResult>[] = [
      { shipRounds: 120, shipHits: 8 }, { shipRounds: 1234, shipHits: 56, transportGunHits: 7, transportGunSunk: true }, { shipRounds: 50, shipHits: 3, transportGunHits: 2 },
      { aaRounds: 345, downs: 1, downsSeaplane: 1 }, { aaRounds: 345, downs: 3, downsSeaplane: 1 }, { aaRounds: 99, downs: 2, downsSortie: 2 }, { aaRounds: 99, downs: 3, downsSortie: 1 }, { aaRounds: 10, downs: 0 },
      { blindTorpedoes: 2, blindKind: 'noship' }, { blindTorpedoes: 1, blindKind: 'barge' as never },
      { shipRounds: 1234, shipHits: 56, transportGunHits: 7, transportGunSunk: true, aaRounds: 345, downs: 3, downsSeaplane: 1, blindTorpedoes: 2 },
    ];
    for (const s of shapes) {
      const a = { ...base, ...s } as ArmsResult;
      const en = armsResultLineEn(a);
      expectEn(en, HUD_FONT_STATUS_PX);
      expect(digits(en), en).toEqual(digits(armsResultLineJa(a)));
    }
  });
});

describe('置き場（ボタン・杯・ソース）', () => {
  it('ボタンの語（任務一覧・もう一度・同じ任務・新しい夜）', () => {
    for (const s of Object.values(RESULT_BUTTONS_EN)) expect(s).toMatch(ALLOWED);
    const rs = src('scenes/result-scene.ts');
    expect(rs).toContain('title: pick(RESULT_LIST_JA, RESULT_BUTTONS_EN.list)');
    expect(rs).toContain('sub: pick(RESULT_RETRY_SUB_JA, RESULT_BUTTONS_EN.retrySub)');
    // v0.13.6 の新しい語: 字の種類・ボタンの幅（320 − 2 × 32）に 16 px 以上で入る・日本語と同じ数
    for (const s of Object.values(RESULT_SCREEN_EN)) expect(typeof s === 'string' ? s : s(2, 7, 'Stop the Tokyo Express')).toMatch(ALLOWED);
    for (const [s, px] of [[RESULT_SCREEN_EN.log, 28], [RESULT_SCREEN_EN.close, 28], [RESULT_SCREEN_EN.logSub, 18], [RESULT_SCREEN_EN.listSub, 18], [RESULT_BUTTONS_EN.retrySub, 18]] as const) expect(16 / px, s).toBeLessThanOrEqual((320 - 2 * 32) / textWidthPx(s, px));
    expect(digits(RESULT_SCREEN_EN.ident(2, 7, 'x'))).toEqual(digits(resultIdentJa(2, 7, 'x')));
  });
  it('scene は文を持たない（日本語は ui/result-lines・英語は ui/result-lines-en・ui/result-body-en を isEn() で選ぶ）', () => {
    const rs = src('scenes/result-scene.ts');
    const code = rs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/[　-〿぀-ヿ㐀-䶿一-鿿＀-￯]/);
    const vd = src('ui/result-view-data.ts'); // v0.13.6: 文書の組み立ては ui/result-view-data（字は持たない）
    expect(vd.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')).not.toMatch(/[　-〿぀-ヿ㐀-䶿一-鿿＀-￯]/);
    for (const pair of [
      'isEn() ? resultHeadLineEn(r, achieved, hardV) : resultHeadLineJa(r, achieved, hardV)',
      'isEn() ? resultBodyLinesEn(r, hardV) : resultBodyLines(r, hardV)',
      'isEn() ? resultScoreLineEn(r, score) : resultScoreLineJa(r, score)',
      'isEn() ? resultPointsLineEn(r, score, scoringParams) : resultPointsLineJa(r, score, scoringParams)',
      'isEn() ? resultTailRowsEn(r, score, scoringParams) : resultTailRowsJa(r, score, scoringParams)',
    ]) expect(vd).toContain(pair);
    expect(src('systems/kpi-storage.ts')).toContain('byBand: isEn() ? tallyEntriesEn(t, data.hitRateModel.kpi_by_range) : tallyEntriesJa(t, data.hitRateModel.kpi_by_range),');
    expect(src('systems/mission-telemetry.ts')).toContain('raidLine: isEn() ? raidResultLineEn(w.sortie, w.setup.raid, startFireS) : raidResultLine(w.sortie, w.setup.raid, startFireS),');
  });
  it('杯の 1 行（Briefing と同じ語）は 1 行の大きさで収まる', () => {
    expectEn('Hard · Hist. · Default', RESULT_UI.TROPHY_PX);
    expect([HUD_FONT_STEP_PX, HUD_FONT_HEADING_PX, HUD_FONT_STATUS_PX]).toEqual([24, 20, 20]);
  });
});
