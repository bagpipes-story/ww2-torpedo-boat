// 米の任務の固有の文の英語（v0.11.0 S5）: 大発掃討（us_03）・海峡のレーダーと列（us_04・us_05 の片道）・報告（us_05）・止まった艦（us_06）・救助（us_07）と史実モードの 2 行目。
// 英語の組み立てが日本語と同じ色を返し、英語の字だけで、数が日本語と同じ順か（分かれの取り違えの網）、置き場に収まるか（2 行目は W 1280 で lineFitScale に縮んで 16 px 以上・
// 任務の行は 556 px に縮んで 16 px 以上・Result は 1,232 px に縮んで 16 px 以上・左上の時計は 184 px）、data の名が表に全部あるか、呼ぶ側が言語で分けているかを見る。
// 材料はシード付きの乱数で欄を重ねた小さな物（Phaser なし）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { applyStoreItems } from '../src/config/custom-loadout';
import { gunLabelEn } from '../src/i18n/en/briefing';
import { OBJECTIVE_LINE_PX } from '../src/config/objective-hud-config';
import { BOW_ON_NOUN_BY_CLASS_JA } from '../src/config/strait-hud-config';
import { ANCHOR_REASON_ALARM, ANCHOR_REASON_DAWN, ANCHOR_REASON_HIT, ANCHOR_REASON_SEEN, ANCHOR_REASON_WAKE } from '../src/core/anchored-ship';
import type { BoatTelemetry, RadarTelemetry, ReconTelemetry } from '../src/core/boat-telemetry';
import { createDawnTelemetry, type DawnResult } from '../src/core/dawn-air';
import { GUN_BLOCKED, GUN_FIRING, GUN_OUT_OF_ARC, GUN_OUT_OF_RANGE, GUN_SAFE } from '../src/core/gun-battery';
import { CALL_DAWN, CALL_EXPENDED, CALL_FUEL, CALL_SUNK } from '../src/core/mission-flow';
import { PT_GUN_RELOAD } from '../src/core/pt-gun';
import { createPtTelemetry } from '../src/core/pt-boats';
import { RECON_NONE, RECON_PENDING, RECON_RELAYED, RECON_SENT, RECON_TRACKING } from '../src/core/recon-report';
import type { RescueResult, RescueTelemetry } from '../src/core/rescue-telemetry';
import { SeededRng } from '../src/core/rng';
import * as ANCHOR from '../src/i18n/en/anchor';
import * as BARGE from '../src/i18n/en/barge';
import * as RECON from '../src/i18n/en/recon';
import * as RESCUE from '../src/i18n/en/rescue';
import * as STRAIT from '../src/i18n/en/strait';
import { setLang } from '../src/i18n/lang';
import { ANCHOR_REASON_JA, anchorResultLineJa, type AnchorResult } from '../src/ui/anchor-result';
import { anchorLine, anchorWithdrawJa } from '../src/ui/anchor-texts';
import { anchorLineEn, anchorResultLineEn, anchorWithdrawEn } from '../src/ui/anchor-lines-en';
import { BARRAGE_LINE, BARRAGE_LINE_EN } from '../src/ui/barrage-lines';
import { bargeEventLineEn, bargeResultHeadEn, bargeResultLinesEn, bargeRunLineEn, bargeSightedLineEn, batteryLineEn, gunLineEn } from '../src/ui/barge-lines-en';
import { lineFitScale } from '../src/ui/dawn-lines';
import { bargeEventLine, bargeResultLines, bargeRunLine, bargeSightedLine, batteryLine, gunLine, normalLineJa } from '../src/ui/hud-lines';
import { normalLineEn } from '../src/ui/hud-lines-en';
import { MISSION_BOW_ON } from '../src/ui/mission-mode';
import { radarResultLineJa, type RadarResult } from '../src/ui/radar-result';
import { RADAR_EV_FIRST, RADAR_EV_NEW, RADAR_EV_RETURN, RADAR_EV_VILA, radarEventLineJa } from '../src/ui/radar-lines';
import { reconCallEn, reconFleetLineEn, reconLineEn, reconObjectiveTextEn, reconReportLineEn, reconStandingEn } from '../src/ui/recon-lines-en';
import { reconFleetLineJa, reconReportLineJa, type ReconResult } from '../src/ui/recon-result';
import { RECON_BOOM_JA, RECON_RELAYED_JA, reconCallJa, reconCapHitLineJa, reconRadioLineJa, reconSeenLineJa, reconSentLineJa, reconStandingJa } from '../src/ui/recon-texts';
import { RECON_OBJECTIVE } from '../src/ui/objective-specs';
import {
  rescueBannerLinesEn, rescueCallHeadEn, rescueFriendlyLineEn, rescueHeadEn, rescueMissionLineEn, rescueResultLinesEn, rescueStandingEn, rescueTimeLineEn,
} from '../src/ui/rescue-lines-en';
import { rescueFriendlyLineJa, rescueHeadJa, rescueResultLines, rescueTimeLineJa } from '../src/ui/rescue-result';
import {
  rescueBannerLines, rescueBlowJa, rescueCallHeadJa, rescueClockJa, rescueMineJa, rescueMissionLineJa, rescueObjectiveFriendlyJa, rescueObjectiveJa, rescuePickedJa, rescueRetreatJa, rescueSboatJa,
  rescueSeaShellJa, rescueShellJa, rescueStandingJa, rescueTransferJa, rescueWave2Ja,
} from '../src/ui/rescue-texts';
import type { BargeResult, PtResult } from '../src/ui/result-types';
import { straitLine } from '../src/ui/strait-lines';
import { radarEventLineEn, radarResultLineEn, straitLineEn, straitResultLineEn } from '../src/ui/strait-lines-en';
import { straitResultLineJa, type StraitResult } from '../src/ui/strait-result';
import { TORPEDO_DEFENSE_LINE, TORPEDO_DEFENSE_LINE_EN } from '../src/ui/torpedo-defense-lines';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
/** 英語の字（ASCII と · × — → ← − ✓ ° NBSP） */
const ALLOWED = /^[\x20-\x7e·×—→←−✓° \n]*$/;
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];
const line2Px = (s: string): number => 22 * lineFitScale(textWidthPx(s, 22), 1280, 220);
const resultPx = (s: string, px: number): number => px * Math.min(1, 1232 / textWidthPx(s, px));
const objectivePx = (s: string): number => OBJECTIVE_LINE_PX * Math.min(1, 556 / textWidthPx(s, OBJECTIVE_LINE_PX));
const BEARINGS = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];

function clean(en: string): void {
  expect(en, en).toMatch(ALLOWED);
  expect(en, en).not.toMatch(/·\s*·|\s{3,}|undefined|NaN/);
}
function sameNums(ja: string, en: string, what: string): void {
  clean(en);
  expect(digits(en), `${what}: ${ja} ⇔ ${en}`).toEqual(digits(ja));
}
function twin(ja: { text: string; color: string } | null, en: { text: string; color: string } | null, what: string): void {
  expect(en === null, what).toBe(ja === null);
  if (!ja || !en) return;
  expect(en.color, `${what}: ${en.text}`).toBe(ja.color);
  sameNums(ja.text, en.text, what);
  expect(line2Px(en.text), `${what}: ${en.text}`).toBeGreaterThanOrEqual(16);
}
const pickOf = <T>(r: SeededRng, xs: readonly T[]): T => xs[Math.floor(r.next() * xs.length)]!;
const int = (r: SeededRng, n: number): number => Math.floor(r.next() * n);

afterEach(() => setLang('ja'));

/** 両方の言語で組む（英語の関数は setLang('en') の間に呼ぶ） */
function both<T>(ja: () => T, en: () => T): [T, T] {
  setLang('ja');
  const a = ja();
  setLang('en');
  const b = en();
  setLang('ja');
  return [a, b];
}

function tele(over: Partial<BoatTelemetry> = {}): BoatTelemetry {
  return {
    timeLeftS: 100, hits: 0, shipsSunk: 0, shipsTotal: 1, transportEnabled: false, transportSunk: false, torpedoesLeft: 2, hp: 100,
    gunMission: true, gunStatus: GUN_SAFE, gunFast: false, gunSteadyKt: 13, gunRangeM: 600, gunEffectiveM: 300, gunReloadLeftS: 0, targetStep: 'silent', playerDetected: false, detectRangeM: 812,
    bargesSunk: 1, bargesBeached: 0, bargesTotal: 5, bargesQuota: 3, bargeHint: '大発は南の岸沿いを東から', enemySighted: false,
    batteryInArc: false, batteryAlerted: false, shallowState: 0, shallowSafeKt: 10, stormState: 0, stormNorth: true, stormSafeKt: 12, stormFast: false,
    pt: createPtTelemetry(), dawn: createDawnTelemetry(), callFlags: 0,
    ...over,
  } as BoatTelemetry;
}

describe('大発掃討（us_03）', () => {
  it('2 行目の 5 つの行は日本語と同じ色・同じ数・英語の字・16 px 以上', () => {
    const r = new SeededRng(31);
    for (let i = 0; i < 3000; i++) {
      const t = tele({
        gunStatus: pickOf(r, [GUN_FIRING, GUN_FIRING, PT_GUN_RELOAD, GUN_OUT_OF_ARC, GUN_OUT_OF_RANGE, GUN_BLOCKED, GUN_SAFE]),
        gunFast: r.next() < 0.3, gunReloadLeftS: r.next() * 4, bargesSunk: int(r, 6), bargesBeached: int(r, 3), playerDetected: r.next() < 0.3,
        targetStep: pickOf(r, ['stop', 'silent', 'cruise', 'full'] as const), detectRangeM: 100 + r.next() * 3000,
        batteryInArc: r.next() < 0.3, batteryAlerted: r.next() < 0.5, shallowState: int(r, 3), shallowSafeKt: 5 + int(r, 10),
      });
      const dist = 1 + int(r, 80);
      const esc = int(r, 3) === 0 ? 0 : 1 + int(r, 30);
      const sh = 1 + int(r, 10);
      twin(...both(() => gunLine(t, dist, esc, sh), () => gunLineEn(t, dist, esc, sh)), 'gun');
      const d = 50 * (1 + int(r, 40));
      twin(...both(() => bargeSightedLine(t, d, sh), () => bargeSightedLineEn(t, d, sh)), 'sighted');
      twin(...both(() => batteryLine(t, sh), () => batteryLineEn(t, sh)), 'battery');
      twin(...both(() => bargeRunLine(t, esc + 1, sh), () => bargeRunLineEn(t, esc + 1, sh)), 'run');
      const ev = 1 + int(r, 2);
      twin(...both(() => bargeEventLine(t, ev), () => bargeEventLineEn(t, ev)), 'event');
    }
  });
  it('平常の行の狩り場の手引きは 2 つの 8 方位を英語の短い字で', () => {
    const t = tele({ bargesSunk: 0 });
    const [ja, en] = both(() => normalLineJa(t, 0, ''), () => normalLineEn(t, 0));
    expect(ja).toContain('大発は南の岸沿いを東から');
    expect(en).toBe('Barges come along the S shore from the E');
    for (const a of BEARINGS) for (const b of BEARINGS) expect(BARGE.bargeHintEn(`大発は${a}の岸沿いを${b}から`)).toMatch(/^Barges come along the [NESW]{1,2} shore from the [NESW]{1,2}$/);
  });
  it('Result の大発の行は同じ数・24 px で 1,232 px に縮んで 16 px 以上', () => {
    const r = new SeededRng(32);
    for (let i = 0; i < 2000; i++) {
      const shots = int(r, 3) === 0 ? 0 : 1 + int(r, 900);
      const kill = int(r, 3) === 0 ? NaN : 30 + r.next() * 400;
      const b = {
        enemyId: 'ijn_daihatsu', total: 1 + int(r, 8), sunk: int(r, 8), beached: int(r, 8), quota: 1 + int(r, 5), shots, hits: Math.min(shots, int(r, 300)), firstShotM: r.next() * 900,
        firstShotBand: pickOf(r, ['stop', 'silent', 'cruise', 'full']), firstDetectM: int(r, 2) === 0 ? NaN : r.next() * 1500, flashFirst: r.next() < 0.5,
        killMinM: kill, killMaxM: Number.isNaN(kill) ? NaN : int(r, 2) === 0 ? kill : kill + r.next() * 300, mgHits: int(r, 40), mgDamage: int(r, 99),
        batteryEnabled: r.next() < 0.5, batteryInArcS: r.next() < 0.3 ? 0 : r.next() * 300, batteryShots: int(r, 60), batteryHits: int(r, 9), batteryDamage: int(r, 99),
      } as unknown as BargeResult;
      const [ja, en] = both(() => bargeResultLines(b), () => bargeResultLinesEn(b));
      expect(en.length).toBe(ja.length);
      ja.forEach((l, k) => {
        sameNums(l, en[k]!, 'barge result');
        expect(resultPx(en[k]!, 24)).toBeGreaterThanOrEqual(16);
      });
      const head = bargeResultHeadEn(b);
      sameNums(`大発 撃破 ${b.sunk} / ${b.total}（ノルマ ${b.quota} ・ 上陸 ${b.beached}）`, head, 'barge head');
    }
  });
  it('任務の行（[Mission] Barge kills …）は 556 px に縮んで 16 px 以上・世界の沿岸砲の札は英語', () => {
    for (let s = 0; s <= 8; s++) for (let b = 0; b <= 8; b++) {
      const t = tele({ bargesSunk: s, bargesBeached: b, bargesTotal: 10, bargesQuota: 3 });
      const left = Math.max(0, t.bargesTotal - s - b);
      const line = s >= 3 ? BARGE.OBJECTIVE_BARGE_EN.done(s, 3, left) : BARGE.OBJECTIVE_BARGE_EN.going(s, 3, b, left, s + left < 3);
      clean(line);
      expect(objectivePx(line), line).toBeGreaterThanOrEqual(16);
    }
    expect(BARGE.BATTERY_LABEL_EN).toMatch(ALLOWED);
    expect(src('systems/shore-battery.ts')).toContain('pick(BATTERY_LABEL, BATTERY_LABEL_EN)');
    expect(src('ui/objective-specs.ts')).toContain('OBJECTIVE_BARGE_EN.done');
  });
});

/** レーダーのテレメトリ（乱数の位置） */
function radarTele(r: SeededRng, east: string, oneWay: boolean): RadarTelemetry {
  const p = (): number => r.next() * 6000;
  return {
    enabled: true, shipRangeM: 4000, sweeps: 10, contacts: 1 + int(r, 9), nearestM: 2000, firstS: 3, firstX: p(), firstY: p(), firstFromX: p(), firstFromY: p(),
    newCount: 1, newX: p(), newY: p(), lostCount: 0, lostX: p(), lostY: p(), fromX: p(), fromY: p(), widthM: 6000, eastJa: east, eastOneWay: oneWay,
  } as unknown as RadarTelemetry;
}

describe('海峡のレーダーと列（us_04・us_05）', () => {
  it('レーダーの出来事の 4 つと衝突の危険は同じ数・英語の字・16 px 以上', () => {
    const r = new SeededRng(41);
    for (let i = 0; i < 2000; i++) {
      const rt = radarTele(r, pickOf(r, ['ビラ', 'スリガオ海峡']), r.next() < 0.5);
      for (const k of [RADAR_EV_FIRST, RADAR_EV_NEW, RADAR_EV_VILA, RADAR_EV_RETURN]) {
        const [ja, en] = both(() => radarEventLineJa(k, rt), () => radarEventLineEn(k, rt));
        sameNums(ja, en, `radar ${k}`);
        expect(line2Px(en), en).toBeGreaterThanOrEqual(16);
      }
      const view = { radarKind: 0, radarText: '', bowStep: 1 + int(r, 6), bowPicket: r.next() < 0.5 };
      twin(...both(() => straitLine(MISSION_BOW_ON, view), () => straitLineEn(MISSION_BOW_ON, view)), 'bow');
    }
  });
  it('Result のレーダーと列の通過の行は同じ数・20 px で 16 px 以上', () => {
    const r = new SeededRng(42);
    for (let i = 0; i < 2000; i++) {
      const rr: RadarResult = { firstS: pickOf(r, [NaN, 0.02, 12.4, 200]), firstDx: r.next() * 6000 - 3000, firstDy: r.next() * 6000 - 3000, unseenShots: int(r, 5), unseenHits: int(r, 3) };
      const [a, b] = both(() => radarResultLineJa(rr), () => radarResultLineEn(rr));
      sameNums(a, b, 'radar result');
      expect(resultPx(b, 20)).toBeGreaterThanOrEqual(16);
      const sr: StraitResult = { forceJa: pickOf(r, ['東京急行', '列']), vilaJa: 'ビラ', inCount: int(r, 6), outCount: int(r, 6), sunk: int(r, 4), away: int(r, 4), inbound: int(r, 3) };
      const [c, d] = both(() => straitResultLineJa(sr), () => straitResultLineEn(sr));
      sameNums(c, d, 'strait result');
      expect(resultPx(d, 20)).toBeGreaterThanOrEqual(16);
    }
  });
  it('data の揚陸の地・陸と切れ目の名が表に全部ある', () => {
    const seen = new Set<string>();
    const walk = (o: unknown, k = ''): void => {
      if (Array.isArray(o)) o.forEach((v) => walk(v));
      else if (o && typeof o === 'object') for (const [kk, v] of Object.entries(o)) walk(v, kk);
      else if (typeof o === 'string' && (k === 'vila_label_ja')) seen.add(`east:${o}`);
    };
    const shores = new Set<string>();
    for (const m of gameData.missionsSeed.missions as unknown as { v0_1_prototype?: { shores?: Record<string, { labels?: { label_ja: string }[]; gap_label_ja?: string }> } }[]) {
      walk(m);
      for (const side of Object.values(m.v0_1_prototype?.shores ?? {})) {
        for (const l of side.labels ?? []) shores.add(l.label_ja);
        if (side.gap_label_ja) shores.add(side.gap_label_ja);
      }
    }
    for (const s of seen) expect(STRAIT.STRAIT_EN_KEYS.east, s).toContain(s.slice(5));
    for (const s of shores) expect(STRAIT.STRAIT_EN_KEYS.shores, s).toContain(s);
    expect(shores.size).toBeGreaterThanOrEqual(7);
  });
});

function reconTele(r: SeededRng, stage: number): ReconTelemetry {
  return {
    stage, radioBroken: r.next() < 0.5, trackedS: r.next() * 20, trackLeftS: r.next() * 20, seenAtS: 100, seenCount: 1 + int(r, 3), sentAtS: NaN, pendingAtS: NaN, radioBrokenAtS: NaN, relayedAtS: NaN,
    draws: 0, eventCount: 0, events: 0, relayDx: 1, relayDy: 1, relayRadiusM: 300, relayJa: '隣の分隊', identifyJa: '戦艦', fleetJa: '東へ 18 ノット', capHits: 0, capHitN: 3, capHitJa: '戦艦', capSeen: new Uint8Array(7),
  };
}

describe('報告（us_05）', () => {
  it('出来事の 6 つ・常の文・任務の行・呼びかけの頭は同じ数・英語の字・置き場に収まる', () => {
    const r = new SeededRng(51);
    const nouns = Object.values(BOW_ON_NOUN_BY_CLASS_JA);
    for (let i = 0; i < 1000; i++) {
      const noun = pickOf(r, nouns);
      const n = 1 + int(r, 5);
      const s = int(r, 60);
      const dir = pickOf(r, BEARINGS);
      for (const [ja, en] of [
        both(() => reconSeenLineJa(noun, s), () => RECON.RECON_LINE_EN.seen(noun, s)),
        both(() => reconSentLineJa(noun, n, '東へ 18 ノット'), () => RECON.RECON_LINE_EN.sent(noun, n, '東へ 18 ノット')),
        both(() => reconRadioLineJa(dir, '隣の分隊'), () => RECON.RECON_LINE_EN.radio(dir, '隣の分隊')),
        both(() => reconCapHitLineJa(noun, n), () => RECON.RECON_LINE_EN.capHit(noun, n)),
        [RECON_RELAYED_JA, RECON.RECON_LINE_EN.relayed],
        [RECON_BOOM_JA, RECON.RECON_LINE_EN.boom],
      ] as [string, string][]) {
        sameNums(ja, en, 'recon event');
        expect(line2Px(en), en).toBeGreaterThanOrEqual(16);
      }
      const stage = pickOf(r, [RECON_NONE, RECON_TRACKING, RECON_PENDING, RECON_SENT, RECON_RELAYED]);
      const rt = reconTele(r, stage);
      const t = { recon: rt } as unknown as BoatTelemetry;
      const [a, b] = both(() => reconStandingJa(rt), () => reconStandingEn(rt));
      sameNums(a, b, 'recon standing');
      twin(...both(() => ({ text: a, color: (reconLineEn(t, true, undefined) ?? { color: '' }).color }), () => reconLineEn(t, true, undefined)), 'recon line color');
      const [c, d] = both(() => RECON_OBJECTIVE.text(t), () => RECON_OBJECTIVE.text(t));
      expect(d).toBe(reconObjectiveTextEn(rt));
      sameNums(c, d, 'recon objective');
      expect(objectivePx(d), d).toBeGreaterThanOrEqual(16);
      const [e, f] = both(() => reconCallJa(t), () => reconCallEn(t));
      expect(f === '').toBe(e === '');
    }
    expect(RECON.fleetEn('東へ 18 ノット')).toBe('Heading E at 18 kt');
  });
  it('Result の 2 行は同じ数・報告の行は 20 px で 1,232 px の内・艦隊の行は縮んで 16 px 以上（尾は収まらなければ落ちる）', () => {
    const r = new SeededRng(52);
    for (let i = 0; i < 2000; i++) {
      const bbSunk = int(r, 3);
      const rr: ReconResult = {
        stage: pickOf(r, [RECON_NONE, RECON_TRACKING, RECON_PENDING, RECON_SENT, RECON_RELAYED]), seenAtS: int(r, 3) === 0 ? NaN : r.next() * 300, sentAtS: r.next() * 300, relayedAtS: r.next() * 300,
        trackedS: r.next() * 20, identifyJa: '戦艦', relayJa: '隣の分隊', total: 7, bbHits: int(r, 9), caHits: int(r, 5), ddHits: int(r, 5), bbSunk, caSunk: int(r, 2), ddSunk: int(r, 4),
        detonations: int(r, bbSunk + 1), gone: int(r, 8), shipKills: [],
      };
      const [a, b] = both(() => reconReportLineJa(rr), () => reconReportLineEn(rr));
      sameNums(a, b, 'recon report');
      const [c, d] = both(() => reconFleetLineJa(rr), () => reconFleetLineEn(rr));
      sameNums(c, d, 'recon fleet');
      expect(textWidthPx(b, 20), b).toBeLessThanOrEqual(1232);
      expect(resultPx(d, 20), d).toBeGreaterThanOrEqual(16);
    }
  });
  it('艦種の名詞と中継の輪の名が表に全部ある', () => {
    for (const n of Object.values(BOW_ON_NOUN_BY_CLASS_JA)) expect(RECON.RECON_EN_KEYS.nouns, n).toContain(n);
    expect(RECON.RECON_EN_KEYS.relays).toContain('隣の分隊');
  });
});

describe('止まった艦（us_06）', () => {
  it('出来事・夜明けの帯の退く行・Result は同じ数と色・英語の字', () => {
    const r = new SeededRng(61);
    for (let i = 0; i < 500; i++) {
      for (const kind of [0, 1, 2, 3]) {
        const c = { kind, step: 1 + int(r, 40) };
        twin(...both(() => anchorLine(c), () => anchorLineEn(c)), 'anchor line');
      }
      const t = tele({
        anchor: {} as never, transportEnabled: r.next() < 0.8, transportSunk: r.next() < 0.3, shipsSunk: int(r, 3), shipsTotal: 2, torpedoesLeft: int(r, 3),
        dawn: { ...createDawnTelemetry(), forceJa: '日本の艦', retireJa: pickOf(r, BEARINGS) },
      });
      const [a, b] = both(() => anchorWithdrawJa(t, 'X'), () => anchorWithdrawEn(t, 'X'));
      expect(b === 'X').toBe(a === 'X');
      if (b !== 'X') sameNums(a, b, 'withdraw');
      const ar: AnchorResult = {
        nameJa: pickOf(r, ['卯月', '駆逐艦']), sunk: r.next() < 0.5, underwayS: int(r, 2) === 0 ? NaN : r.next() * 300,
        reason: pickOf(r, [ANCHOR_REASON_SEEN, ANCHOR_REASON_WAKE, ANCHOR_REASON_HIT, ANCHOR_REASON_ALARM, ANCHOR_REASON_DAWN]), heldShots: int(r, 5), heldHits: int(r, 3), backdropS: r.next() * 200,
      };
      const [c, d] = both(() => anchorResultLineJa(ar), () => anchorResultLineEn(ar));
      sameNums(c, d, 'anchor result');
      expect(resultPx(d, 20)).toBeGreaterThanOrEqual(16);
    }
  });
  it('気づいた理由の英語は日本語と同じ番号が全部ある', () => {
    for (const k of Object.keys(ANCHOR_REASON_JA)) expect(ANCHOR.ANCHOR_REASON_EN[Number(k)], k).toMatch(ALLOWED);
  });
});

function rescueTele(r: SeededRng): RescueTelemetry {
  const cap = 20;
  const aboard = int(r, cap + 1);
  return {
    capacity: cap, objective: 40, total: 60, fitchJa: 'フィッチ', corryJa: 'コリー', fitchRingM: 300, pickupMaxKt: 5, coverM: 1700,
    aboard, delivered: int(r, 60), deliveredAtReturn: 0, onWater: int(r, 60), lostShell: 0, byOthers: 0, lostSunk: 0, objectiveReached: r.next() < 0.3, timeUp: false,
    picking: r.next() < 0.2, transferring: r.next() < 0.2, pickSeq: 0, pickRun: 0, transferSeq: 0, transferRun: 0, shellSeq: 0,
    nearDx: r.next() * 200, nearDy: r.next() * 200, nearCount: int(r, 8), fitchDx: r.next() * 600, fitchDy: r.next() * 600,
    minesSeen: 0, minesBlown: 0, mineSeenSeq: 0, mineDx: NaN, mineDy: NaN, mineBlowSeq: 0, sboatRetreated: 0, sboatRetreatSeq: 0, sboatCovered: 0,
    seaShellSeq: 0, wave2Seq: 0, wave2Count: 0, wave2Dx: NaN, wave2Dy: NaN, friendlySeq: 0, friendlyCount: int(r, 3), friendlyPicked: 0, friendlyJa: '味方の艇',
    batteryDx: new Float64Array(0), batteryDy: new Float64Array(0), batteryInArc: new Uint8Array(0), batteryFired: new Uint32Array(0),
  };
}

describe('救助（us_07）', () => {
  it('出来事の 11 の文は同じ数・英語の字・16 px 以上', () => {
    const r = new SeededRng(71);
    for (let i = 0; i < 1500; i++) {
      const n = 1 + int(r, 40);
      const k = 1 + int(r, 3);
      const dir = pickOf(r, BEARINGS);
      const d = 10 * int(r, 30);
      const aboard = int(r, 21);
      const pairsList: [string, string][] = [
        both(() => rescuePickedJa(n, aboard, 20), () => RESCUE.RESCUE_LINE_EN.picked(n, aboard, 20)),
        both(() => rescueTransferJa('フィッチ', n, n + 3), () => RESCUE.RESCUE_LINE_EN.transfer('フィッチ', n, n + 3)),
        both(() => rescueObjectiveJa(40), () => RESCUE.RESCUE_LINE_EN.objective(40)),
        both(() => rescueObjectiveFriendlyJa(40, '味方の艇', k), () => RESCUE.RESCUE_LINE_EN.objectiveFriendly(40, k)),
        both(() => rescueShellJa(n), () => RESCUE.RESCUE_LINE_EN.shell(n)),
        both(() => rescueSeaShellJa(n), () => RESCUE.RESCUE_LINE_EN.seaShell(n)),
        both(() => rescueMineJa(dir, d, k), () => RESCUE.RESCUE_LINE_EN.mine(dir, d, k)),
        both(() => rescueBlowJa(n), () => RESCUE.RESCUE_LINE_EN.blow(n)),
        both(() => rescueSboatJa('Sボート', k, dir, 'フィッチ', 1700), () => RESCUE.RESCUE_LINE_EN.sboat('Sボート', k, dir, 'フィッチ', 1700)),
        both(() => rescueRetreatJa('フィッチ', 'Sボート'), () => RESCUE.RESCUE_LINE_EN.retreat('フィッチ', 'Sボート')),
        both(() => rescueWave2Ja('Sボート', k, dir, 'フィッチ', 1700), () => RESCUE.RESCUE_LINE_EN.wave2('Sボート', k, dir, 'フィッチ', 1700)),
      ];
      for (const [ja, en] of pairsList) {
        sameNums(ja, en, 'rescue event');
        expect(line2Px(en), en).toBeGreaterThanOrEqual(16);
      }
    }
  });
  it('常の文・任務の行・呼びかけの頭・帯・時計は同じ数・置き場に収まる', () => {
    const r = new SeededRng(72);
    for (let i = 0; i < 2000; i++) {
      const rt = rescueTele(r);
      const pt = { ...createPtTelemetry(), enabled: r.next() < 0.5, alive: int(r, 3), leaveDirJa: pickOf(r, BEARINGS) };
      const t = tele({ rescue: rt, pt, batteryInArc: r.next() < 0.3, batteryAlerted: r.next() < 0.5, callFlags: pickOf(r, [0, CALL_FUEL, CALL_DAWN, CALL_SUNK, CALL_EXPENDED]), dawn: { ...createDawnTelemetry(), reached: r.next() < 0.5 } });
      const [a, b] = both(() => rescueStandingJa(t), () => rescueStandingEn(t));
      sameNums(a, b, 'standing');
      expect(line2Px(b), b).toBeGreaterThanOrEqual(16);
      const [c, d] = both(() => rescueMissionLineJa(rt), () => rescueMissionLineEn(rt));
      sameNums(c, d, 'mission line');
      expect(objectivePx(d), d).toBeGreaterThanOrEqual(16);
      const [e, f] = both(() => rescueCallHeadJa(t), () => rescueCallHeadEn(t));
      sameNums(e, f, 'call head');
      expect(f === '').toBe(e === '');
      const [g, h] = both(() => rescueBannerLines(t), () => rescueBannerLinesEn(t));
      expect(h.length).toBe(g.length);
      g.forEach((l, k) => sameNums(l, h[k]!, 'banner'));
      const mss = `${int(r, 7)}:${String(int(r, 60)).padStart(2, '0')}`;
      const reached = r.next() < 0.5;
      const [p, q] = both(() => rescueClockJa(reached, mss), () => RESCUE.rescueClockEn(reached, mss));
      sameNums(p, q, 'clock');
      expect(textWidthPx(q, 20), q).toBeLessThanOrEqual(184);
    }
  });
  it('Result の本文・味方の艇・状況の頭・救助の時間の行は同じ数・1,232 px に縮んで 16 px 以上', () => {
    const r = new SeededRng(73);
    for (let i = 0; i < 2000; i++) {
      const rr: RescueResult = {
        total: 60, objective: 40, delivered: int(r, 60), deliveredAtReturn: int(r, 10), lostShell: int(r, 5), byOthers: int(r, 20), lostSunk: int(r, 20), aboard: int(r, 20), onWater: int(r, 40),
        minesPlaced: 83, minesSeen: int(r, 83), minesBlown: int(r, 3), sboats: 2 + int(r, 4), sboatRetreated: int(r, 3), batteryShots: int(r, 60), batteryHits: int(r, 4),
        sboatWave2: int(r, 4), batterySeaShots: int(r, 20), friendlyBoats: int(r, 3), friendlyPicked: int(r, 20), friendlyJa: '味方の艇', fitchJa: 'フィッチ',
      };
      rr.deliveredAtReturn = Math.min(rr.deliveredAtReturn, rr.delivered);
      const pt = r.next() < 0.3 ? null : ({ passes: int(r, 9), hits: int(r, 20), retired: int(r, 3), sunk: int(r, 3), nameJa: 'Sボート' } as unknown as PtResult);
      const returned = r.next() < 0.5;
      const [a, b] = both(() => rescueResultLines(rr, pt, returned), () => rescueResultLinesEn(rr, pt, returned));
      a.forEach((l, k) => {
        if (k < 3) sameNums(l, b[k]!, `rescue result ${k}`);
        expect(resultPx(b[k]!, k === 0 ? 24 : 20), b[k]).toBeGreaterThanOrEqual(16);
      });
      const [c, d] = both(() => rescueFriendlyLineJa(rr), () => rescueFriendlyLineEn(rr));
      expect(d === null).toBe(c === null);
      if (c && d) sameNums(c, d, 'friendly');
      const [e, f] = both(() => rescueHeadJa(rr), () => rescueHeadEn(rr));
      sameNums(e, f, 'head');
      const dr = { reached: r.next() < 0.5, timeLeftAtEndS: r.next() * 300, daylightS: r.next() * 200 } as unknown as DawnResult;
      const [g, h] = both(() => rescueTimeLineJa(dr, returned), () => rescueTimeLineEn(dr, returned));
      expect(h === null).toBe(g === null);
      if (g && h) sameNums(g, h, 'time');
    }
  });
  it('data の艦と艇と隊の名が表に全部ある', () => {
    expect(RESCUE.RESCUE_EN_KEYS.names).toEqual(expect.arrayContaining(['フィッチ', 'コリー', '味方の艇']));
    const names = (gameData.enemies.enemies as readonly Record<string, unknown>[]).map((e) => e['name_short_ja']).filter((v): v is string => typeof v === 'string');
    for (const n of names) expect(RESCUE.RESCUE_EN_KEYS.boats, n).toContain(n);
  });
});

describe('ストアの重い砲を足した砲の名（v0.11.0 S7）', () => {
  it('どの任務にどの品を付けても、英語の砲の名は英語の字だけ', () => {
    const items = (gameData.store as unknown as { items: { id: string }[] }).items.map((i) => i.id);
    const labels = new Set<string>();
    for (const m of gameData.missionsSeed.missions as unknown as { id: string }[]) {
      for (const ids of [[], ...items.map((i) => [i]), items]) {
        const d = applyStoreItems(gameData, m.id, ids);
        for (const b of d.boats.boats as unknown as { gun_battery?: { label_ja?: string } | null }[]) if (typeof b.gun_battery?.label_ja === 'string') labels.add(b.gun_battery.label_ja);
      }
    }
    expect(labels.size).toBeGreaterThan(3);
    for (const l of labels) expect(gunLabelEn(l), l).toMatch(ALLOWED);
  });
});

describe('史実モードの 2 行目・表・呼ぶ側', () => {
  it('乱射と魚雷への射撃の行は英語の字で同じ色', () => {
    for (const [ja, en] of [[BARRAGE_LINE, BARRAGE_LINE_EN], [TORPEDO_DEFENSE_LINE, TORPEDO_DEFENSE_LINE_EN]] as const) {
      expect(en.color).toBe(ja.color);
      clean(en.text);
      expect(line2Px(en.text)).toBeGreaterThanOrEqual(16);
    }
  });
  it('新しい英語の表の字の値は英語の字だけ（鍵の一覧は除く）', () => {
    const vals: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') vals.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v !== null && typeof v === 'object') Object.values(v as Record<string, unknown>).forEach(walk);
    };
    for (const mod of [BARGE, STRAIT, RECON, ANCHOR, RESCUE]) for (const [k, v] of Object.entries(mod)) if (!k.endsWith('_KEYS')) walk(v);
    expect(vals.length).toBeGreaterThan(30);
    for (const s of vals) expect(s).toMatch(ALLOWED);
  });
  it('呼ぶ側が言語で分けている（日本語の関数へ英語を渡さない）', () => {
    const special = src('ui/special-line.ts');
    for (const s of ['straitLineEn', 'anchorLineEn', 'reconLineEn', 'rescueLineEn', 'BARRAGE_LINE_EN', 'TORPEDO_DEFENSE_LINE_EN']) expect(special, s).toContain(s);
    const dawn = src('ui/dawn-lines-en.ts');
    expect(dawn).not.toMatch(/return callLineText\(|return dawnBannerLines\(|return clockJa\(/);
    expect(dawn).toContain('rescueBannerLinesEn');
    expect(dawn).toContain('anchorWithdrawEn');
    const body = src('ui/result-body-en.ts');
    expect(body).not.toContain('resultMissionBodyLines(r, hardV)');
    for (const s of ['bargeResultLinesEn', 'rescueResultLinesEn', 'radarResultLineEn', 'straitResultLineEn', 'anchorResultLineEn', 'reconReportLineEn']) expect(body, s).toContain(s);
    expect(src('ui/strait-line-clock.ts')).toContain('isEn() ? radarEventLineEn(kind, t.radar) : radarEventLineJa(kind, t.radar)');
    expect(src('ui/rescue-lines.ts').match(/isEn\(\) \?/g)?.length ?? 0).toBeGreaterThanOrEqual(9);
    expect(src('ui/recon-lines.ts').match(/isEn\(\) \?|pick\(/g)?.length ?? 0).toBeGreaterThanOrEqual(6);
    expect(src('ui/mission-line.ts')).toContain('gunLineEn(t, distStep, escapeS, shallowStep)');
  });
});
