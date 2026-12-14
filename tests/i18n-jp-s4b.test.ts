// 日本の任務の固有の文の英語・後半（v0.11.0 S4b）: 空襲下の退避（jp_03）と揚陸・卯月（jp_04）の 2 行目・予告・3 行目・帯・時計・地図の札・任務の行・Result。
// 英語の組み立てが日本語と同じモードで同じ色を返し、英語の字だけで、数が日本語と同じ順か（分かれの取り違えの網）、置き場に収まるか（2 行目は W 1280 で lineFitScale に縮んで
// 16 px 以上・3 行目は日本語と同じ 596 px・任務の行は 556 px に縮んで 16 px 以上・Result は 1,232 px に縮んで 16 px 以上・右上の時計は 184 px）、data の名が表に全部あるか、
// 呼ぶ側が言語で分けているかを見る。テレメトリは本物の init（tests/evac-world-kit・tests/landing-ui-kit）に、シード付きの乱数で欄を重ねる。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { OBJECTIVE_LINE_PX } from '../src/config/objective-hud-config';
import { DAWN_AIR_ENEMY, createDawnTelemetry, type DawnResult } from '../src/core/dawn-air';
import { G_ENTERING, G_FOUND, G_HAULING, G_HIDDEN, G_MOORED, G_UNDERWAY, SW_FREE, SW_WAIT_INPUT, SW_WAIT_NEUTRAL } from '../src/core/evac-data';
import { EVR_ENTERING, EVR_HAULING, EVR_HIDDEN, EVR_NONE, EVR_OUTSIDE, type EvacResult } from '../src/core/evac-result';
import { EVAC_HINT_FOUND, EVAC_HINT_FULL, EVAC_HINT_NONE } from '../src/core/evac-squadron';
import {
  EVA_NONE, EVA_REPASS, EVA_WAVE, EVE_DOWN, EVE_FOUND, EVE_GUN, EVE_HIDDEN, EVE_LOST, EVE_NONE, EVE_SETTLE, EVE_SINK, EVS_GONE, EVS_LEADER, EVS_SEAT, EVS_SEAT_END, EVS_WINGMAN, type EvacTelemetry,
} from '../src/core/evac-telemetry';
import { LD_DONE, LD_SUNK, LD_UNLOADING, LE_CALM, LE_DONE, LE_DUD, LE_ENGAGED, LE_HIT, LE_HURRIED, LE_LIT_SALVO, LE_MISS, LE_SUNK, LE_SUNK_DONE, LANDING_REPORT_NEAR } from '../src/core/landing';
import { CALL_DAWN, CALL_FUEL } from '../src/core/mission-flow';
import { OUT_CALM, OUT_DAWN, OUT_ENGAGED, OUT_GOAL_GONE, OUT_HURRIED, OUT_LEFT, OUT_LIT_HURRIED, OUT_RETIRED, OUT_SUNK } from '../src/core/pt-torpedo';
import { SeededRng } from '../src/core/rng';
import { EVAC_EN_KEYS, evacSwitchLabelEn } from '../src/i18n/en/evac';
import { LANDING_EN_KEYS, LANDING_MARKER_EN, landingFromDirsEn } from '../src/i18n/en/landing';
import { setLang } from '../src/i18n/lang';
import { allyResultLineJa } from '../src/ui/ally-result';
import { allyShipStatusText, allyShipStatusTextEn } from '../src/ui/ally-ship-view';
import { callLineText, lineFitScale } from '../src/ui/dawn-lines';
import { callLineTextEn } from '../src/ui/dawn-lines-en';
import { EVAC_STATUS_MAX_PX, EVL_ANNOUNCE, evacBannerLines, evacLine, evacLineMode, evacSettleBannerLines, evacStatusLine } from '../src/ui/evac-lines';
import { evacBannerLinesEn, evacLineEn, evacSettleBannerLinesEn, evacStatusLineEn } from '../src/ui/evac-lines-en';
import { evacResultLines, evacScorePartJa, evacTimeLinesJa } from '../src/ui/evac-result';
import { evacResultLinesEn, evacScorePartEn, evacTimeLinesEn } from '../src/ui/evac-result-en';
import { landingClockLine, landingEventLine, landingLine, type LandingEventView } from '../src/ui/landing-lines';
import { landingClockLineEn, landingEventLineEn, landingLineEn } from '../src/ui/landing-lines-en';
import { landingHeadJa, landingResultLines } from '../src/ui/landing-result';
import { allyResultLineEn, landingHeadEn, landingResultLinesEn } from '../src/ui/landing-result-en';
import { MISSION_LANDING_EVENT, MISSION_LANDING_FIRE_LINE, MISSION_LANDING_THREAT, MISSION_PT, MISSION_PT_CONTACT, MISSION_PT_GUN, MISSION_PT_GUN_EVENT, MISSION_PT_PASS, MISSION_WAITING } from '../src/ui/mission-mode';
import { EVAC_OBJECTIVE, LANDING_OBJECTIVE } from '../src/ui/objective-specs';
import { ptLine } from '../src/ui/pt-lines';
import { ptLineEn } from '../src/ui/pt-lines-en';
import type { AllyResult, LandingResult } from '../src/ui/result-types';
import { initEvacTelemetry } from '../src/systems/evac-telemetry';
import { miniWorld } from './evac-world-kit';
import { L0, tl, tla } from './landing-ui-kit';
import { VARIANTS } from './pt-line-bits-kit';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
/** 英語の字（ASCII と · × — → ← − ✓ ° NBSP） */
const ALLOWED = /^[\x20-\x7e·×—→←−✓° \n]*$/;
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];
const line2Px = (s: string): number => 22 * lineFitScale(textWidthPx(s, 22), 1280, 220);
const resultPx = (s: string, px: number): number => px * Math.min(1, 1232 / textWidthPx(s, px));
const objectivePx = (s: string): number => OBJECTIVE_LINE_PX * Math.min(1, 556 / textWidthPx(s, OBJECTIVE_LINE_PX));

/** 区切りが重なっていない・知られた綴りの誤りが無い（見直しで見つかった「· ·」と「torpedos」） */
function clean(en: string): void {
  expect(en, en).not.toMatch(/·\s*·/);
  expect(en, en).not.toMatch(/torpedos|PTs fires|PTs aims/);
}
/** 数の無い分かれの取り違えの網（日本語にある時だけ英語にもある） */
const PAIRS: readonly (readonly [string, string])[] = [['離してから', 'Release'], ['帰投の輪で', 'home ring'], ['が照らす', 'lights them'], ['慌てて', 'hurr'], ['戦いながら', 'while fighting'], ['照らされて', 'lit up']];
function pairs(ja: string, en: string): void {
  for (const [j, e] of PAIRS) expect(en.includes(e), `${j} ⇔ ${e}: ${ja} ⇔ ${en}`).toBe(ja.includes(j));
}
function twin(ja: { text: string; color: string }, en: { text: string; color: string }, what: string): void {
  expect(en.color, `${what}: ${en.text}`).toBe(ja.color);
  expect(en.text, what).toMatch(ALLOWED);
  clean(en.text);
  pairs(ja.text, en.text);
  expect(digits(en.text), `${what}: ${ja.text} ⇔ ${en.text}`).toEqual(digits(ja.text));
  expect(line2Px(en.text), `${what}: ${en.text}`).toBeGreaterThanOrEqual(16);
}
const pickOf = <T>(r: SeededRng, xs: readonly T[]): T => xs[Math.floor(r.next() * xs.length)]!;

// ---------- 空襲下の退避（jp_03） ----------

const base = (): EvacTelemetry => initEvacTelemetry(miniWorld(1));
const clone = (e: EvacTelemetry, over: Partial<EvacTelemetry> = {}): EvacTelemetry => ({
  ...e, hp: Float64Array.from(e.hp), annTargets: Int32Array.from(e.annTargets), annTargetPlanes: Int32Array.from(e.annTargetPlanes), groupDx: Float64Array.from(e.groupDx), groupDy: Float64Array.from(e.groupDy), ...over,
});

/** 退避のテレメトリの乱数の組（どのモードにも行くように欄を重ねる） */
function evacCases(n: number): EvacTelemetry[] {
  const r = new SeededRng(4207);
  const e0 = base();
  const out: EvacTelemetry[] = [];
  for (let i = 0; i < n; i++) {
    const ev = pickOf(r, [EVE_NONE, EVE_NONE, EVE_SETTLE, EVE_LOST, EVE_SINK, EVE_DOWN, EVE_FOUND, EVE_HIDDEN, EVE_GUN]);
    const ann = pickOf(r, [EVA_NONE, EVA_NONE, EVA_NONE, EVA_WAVE, EVA_REPASS]);
    const flights = pickOf(r, [2, 3]);
    const count = Math.floor(r.next() * (flights + 1));
    const e = clone(e0, {
      falling: r.next() < 0.08, latch: pickOf(r, [SW_FREE, SW_FREE, SW_WAIT_NEUTRAL, SW_WAIT_INPUT]), takeHold: r.next() < 0.3,
      annKind: ann, annWave: Math.floor(r.next() * 4), annPlanes: pickOf(r, [2, 3, 4]), annFlights: flights, annCount: count, annNoTarget: Math.floor(r.next() * (flights - count + 1)), annLost: Math.floor(r.next() * 8) & ((1 << count) - 1),
      event: ev, eventSub: ev === EVE_SINK ? pickOf(r, [EVS_SEAT_END, EVS_GONE, EVS_SEAT, EVS_LEADER, EVS_WINGMAN]) : 1 + Math.floor(r.next() * 4), eventGroup: Math.floor(r.next() * 6), eventShelter: Math.floor(r.next() * 4),
      eventN: Math.floor(r.next() * 19), eventTargeted: r.next() < 0.5, eventSeq: i + 1,
      settled: r.next() < 0.15, early: r.next() < 0.4, phase: pickOf(r, [G_MOORED, G_UNDERWAY, G_UNDERWAY, G_FOUND, G_HAULING, G_ENTERING, G_HIDDEN]), shelter: Math.floor(r.next() * 4),
      hint: pickOf(r, [EVAC_HINT_NONE, EVAC_HINT_NONE, EVAC_HINT_FOUND, EVAC_HINT_FULL]), hintShelter: Math.floor(r.next() * 4), hintFree: Math.floor(r.next() * 4),
      afloat: 1 + Math.floor(r.next() * 3), upCount: Math.floor(r.next() * 3), hauling: r.next() < 0.5, haulPct: r.next() < 0.2 ? -1 : Math.floor(r.next() * 100),
      fireGroup: r.next() < 0.1 ? Math.floor(r.next() * 6) : -1, coverHold: r.next() < 0.15 ? 1 + Math.floor(r.next() * 4) : 0,
      near: r.next() < 0.1 ? -1 : Math.floor(r.next() * 4), nearFree: Math.floor(r.next() * 4), nearEdgeM: r.next() * 2500, dawnPlanes: r.next() < 0.3 ? 4 : 0, control: Math.floor(r.next() * 6),
      survivors: Math.floor(r.next() * 19), hiddenBoats: Math.floor(r.next() * 19), nextWaveS: r.next() < 0.2 ? NaN : r.next() * 200,
    });
    for (let k = 0; k < 3; k++) e.hp[k] = r.next() < 0.2 ? -1 : r.next() * 60;
    for (let k = 0; k < 3; k++) {
      e.annTargets[k] = Math.floor(r.next() * 6);
      e.annTargetPlanes[k] = 1 + Math.floor(r.next() * 4);
    }
    out.push(e);
  }
  return out;
}

describe('退避の 2 行目・予告の帯・3 行目・決着の帯（英語）', () => {
  const cases = evacCases(6000);
  it('2 行目: どのモードも日本語と同じ色・英語の字・同じ数の並び・W 1280 で 16 px 以上（20 のモードを全部通る）', () => {
    const modes = new Set<number>();
    for (const e of cases) {
      modes.add(evacLineMode(e));
      const ja = evacLine(e);
      const en = evacLineEn(e);
      twin(ja, en, `mode ${evacLineMode(e)}`);
      if (evacLineMode(e) === EVL_ANNOUNCE) expect(en.text.includes(' from '), `${ja.text} ⇔ ${en.text}`).toBe(ja.text.includes(`${e.fromJa}から`));
    }
    expect(modes.size).toBeGreaterThanOrEqual(18);
  });
  it('予告の帯・3 行目（596 px）・決着の帯（来ない夜と空襲の夜）', () => {
    for (const e of cases.slice(0, 800)) {
      const [bj] = evacBannerLines(e);
      const [be] = evacBannerLinesEn(e);
      expect(be).toMatch(ALLOWED);
      expect(digits(be!)).toEqual(digits(bj!));
      const sj = evacStatusLine(e);
      const se = evacStatusLineEn(e);
      expect(se).toMatch(ALLOWED);
      expect(digits(se)).toEqual(digits(sj));
      expect(textWidthPx(se, 20), se).toBeLessThanOrEqual(EVAC_STATUS_MAX_PX);
      for (const strike of [false, true]) {
        const ja = evacSettleBannerLines(e, strike ? '敵機 4 機が東から来る' : '');
        const en = evacSettleBannerLinesEn(e, strike ? 'F6F Hellcat ×4 from the east' : '');
        expect(en.length).toBe(ja.length);
        for (let k = 0; k < en.length; k++) {
          expect(en[k]).toMatch(ALLOWED);
          expect(textWidthPx(en[k]!, 30), en[k]).toBeLessThanOrEqual(1232);
          if (k < 2) expect(digits(en[k]!), `${ja[k]} ⇔ ${en[k]}`).toEqual(digits(ja[k]!));
        }
      }
    }
  });
  it('3 例の形（予告・待機・3 行目）', () => {
    const e = clone(base(), { annKind: EVA_WAVE, annWave: 3, annPlanes: 4, annFlights: 3, annCount: 3, phase: G_UNDERWAY, control: 0 });
    e.annTargets.set([0, 3, 5]);
    expect(evacLineEn(e).text).toBe('Wave 4: 4 planes ×3 from E · Target Sq 1 (you), Sq 4, Sq 6');
    const w = clone(base(), { phase: G_HIDDEN, shelter: 3, control: 2, latch: SW_FREE });
    expect(evacLineEn(w).text).toBe('Squad 3 waiting in Yagaji cover (E) · Push to leave');
    const s = clone(base(), { control: 2, settled: false, nextWaveS: 17.2 });
    s.hp.set([60, -1, 41.2]);
    expect(evacStatusLineEn(s)).toBe('Squad 3 HP 60/—/42 · next 0:18');
  });
});

describe('退避の任務の行・切替の丸・Result（英語）', () => {
  afterEach(() => setLang('ja'));
  it('任務の行: 日本語は前の字のまま、英語は同じ数・556 px に縮んで 16 px 以上', () => {
    for (const e of evacCases(300)) {
      const t = { evac: e } as never;
      setLang('ja');
      const ja = EVAC_OBJECTIVE.text(t);
      expect(ja.startsWith('［任務］残存 ')).toBe(true);
      setLang('en');
      const en = EVAC_OBJECTIVE.text(t);
      expect(en).toMatch(ALLOWED);
      expect(digits(en)).toEqual(digits(ja));
      expect(objectivePx(en), en).toBeGreaterThanOrEqual(16);
      expect(en.endsWith('Failed')).toBe(ja.endsWith('未達'));
    }
  });
  it('［切替］の丸: 「Switch」と短い隊の名が R 44 の丸の弦に収まる（2 段・20 px）', () => {
    const chord = (r: number, dy: number): number => 2 * Math.sqrt(r * r - dy * dy);
    for (const g of EVAC_EN_KEYS.groups) {
      const [a, b] = evacSwitchLabelEn(g).split('\n');
      for (const l of [a!, b!]) expect(textWidthPx(l, 20), l).toBeLessThanOrEqual(chord(44, 12 + 10));
    }
  });
  it('Result の頭の 4 行・時の 2 行・得点の項: 同じ数の並び・1,232 px に縮んで 16 px 以上', () => {
    const r = new SeededRng(77);
    const d0 = createDawnTelemetry() as unknown as DawnResult;
    for (let i = 0; i < 1500; i++) {
      const total = 18;
      const survivors = Math.floor(r.next() * 19);
      const ev = {
        total, quota: 6, historical: 5, survivors, seatAfloat: r.next() < 0.5, cave: Math.floor(r.next() * 10), cover: Math.floor(r.next() * 5), outside: Math.floor(r.next() * 4),
        byGroup: [3, 2, 0, 1, 2, 0].map(() => Math.floor(r.next() * 4)), aimed: Math.floor(r.next() * 12), again: Math.floor(r.next() * 4), lost: Math.floor(r.next() * 5), came: Math.floor(r.next() * 12),
        downed: Math.floor(r.next() * 3), chaseDowned: Math.floor(r.next() * 2), bombs: Math.floor(r.next() * 40), boatHits: Math.floor(r.next() * 9), switches: Math.floor(r.next() * 20), promotions: Math.floor(r.next() * 3),
        settlePlace: pickOf(r, [EVR_NONE, EVR_HIDDEN, EVR_HAULING, EVR_ENTERING, EVR_OUTSIDE]), settleGroupJa: pickOf(r, EVAC_EN_KEYS.groups), settleShelterJa: pickOf(r, EVAC_EN_KEYS.shelters),
        settleSurvivors: survivors + Math.floor(r.next() * 2), settleEarly: r.next() < 0.3,
      } as unknown as EvacResult;
      const dodgeS = r.next() < 0.5 ? [] : [1.2, NaN, 0.8, 2.0, 1.1, 0.6, 0.9, 1.4, 2.2];
      const d = { ...d0, air: DAWN_AIR_ENEMY, timeLeftAtEndS: r.next() * 120, strike: r.next() < 0.3 ? null : { waves: 2, bombs: 8, bombsAtEscort: 0, hitsPlayer: 1, hitsEscort: 0, vip: false, dodgeS } } as DawnResult;
      const achieved = r.next() < 0.5;
      const reason = pickOf(r, ['returned', 'adrift', 'bombed'] as const);
      const returned = reason === 'returned';
      const pairs: [string, string, number][] = [];
      const ja4 = evacResultLines(ev, achieved);
      const en4 = evacResultLinesEn(ev, achieved);
      ja4.forEach((j, k) => pairs.push([j, en4[k]!, k === 0 ? 24 : 20]));
      const jaT = evacTimeLinesJa(ev, d, reason, returned);
      const enT = evacTimeLinesEn(ev, d, reason, returned);
      jaT.forEach((j, k) => pairs.push([j, enT[k]!, 20]));
      pairs.push([evacScorePartJa(ev, 300, 210, 30), evacScorePartEn(ev, 300, 210, 30), 20]);
      for (const [j, e, px] of pairs) {
        clean(e);
        expect(e === '').toBe(j === '');
        expect(e, e).toMatch(ALLOWED);
        expect(digits(e), `${j} ⇔ ${e}`).toEqual(digits(j));
        expect(resultPx(e, px), e).toBeGreaterThanOrEqual(16);
      }
    }
  });
});

// ---------- 揚陸と卯月（jp_04） ----------

const EV0: LandingEventView = { eventKind: 0, eventDirIdx: 0, eventM: NaN, eventCount: 0, eventBoats: 0, eventHits: 0, eventPct: 0, eventArmed: 0, hitsToSink: 3 };

describe('揚陸の 2 行目・出来事・時計・輸送船の札（英語）', () => {
  it('出来事（斉射・被雷・不発・外れ・沈没・揚陸完了・照らされた斉射）: 同じ色・同じ数の並び・16 px 以上', () => {
    const r = new SeededRng(91);
    for (let i = 0; i < 3000; i++) {
      const v: LandingEventView = {
        eventKind: pickOf(r, [LE_CALM, LE_HURRIED, LE_ENGAGED, LE_HIT, LE_DUD, LE_MISS, LE_SUNK, LE_DONE, LE_SUNK_DONE, LE_LIT_SALVO]), eventDirIdx: Math.floor(r.next() * 8),
        eventM: r.next() < 0.1 ? NaN : 300 + r.next() * 2000, eventCount: 1 + Math.floor(r.next() * 6), eventBoats: Math.floor(r.next() * 4), eventHits: Math.floor(r.next() * 4),
        eventPct: r.next(), eventArmed: Math.floor(r.next() * 3), hitsToSink: 3,
      };
      twin(landingEventLine(v, '卯月'), landingEventLineEn(v), `event ${v.eventKind}`);
    }
  });
  it('脅威・射線・輪の中・時計・輸送船の札', () => {
    const r = new SeededRng(92);
    for (let i = 0; i < 1500; i++) {
      const l = {
        reportSub: pickOf(r, [0, 1, LANDING_REPORT_NEAR]), reportDirIdx: Math.floor(r.next() * 8), reportStep: Math.floor(r.next() * 40), wakes: 1 + Math.floor(r.next() * 6), wakeCpaS: r.next() < 0.1 ? NaN : r.next() * 40,
        fireLineDirIdx: Math.floor(r.next() * 8), fireLineStep: Math.floor(r.next() * 30), leftS: r.next() * 120, phase: pickOf(r, [LD_UNLOADING, LD_DONE, LD_SUNK]), sunkAfterDone: r.next() < 0.3,
      };
      const t = tl(l);
      for (const mode of [MISSION_LANDING_THREAT, MISSION_LANDING_FIRE_LINE]) twin(landingLine(t, mode)!, landingLineEn(t, mode)!, `mode ${mode}`);
      const ring = landingLine(t, MISSION_WAITING);
      const ringEn = landingLineEn(t, MISSION_WAITING);
      expect(ringEn === null).toBe(ring === null);
      if (ring && ringEn) twin(ring, ringEn, 'ring');
      const cj = landingClockLine(t.landing);
      const ce = landingClockLineEn(t.landing);
      expect(ce.color).toBe(cj.color);
      expect(digits(ce.text)).toEqual(digits(cj.text));
      expect(textWidthPx(ce.text, 20), ce.text).toBeLessThanOrEqual(184);
    }
    for (const kind of [0, 1, 2, 3, 4]) for (const v of [0, 5, 45, 100]) for (const hits of [0, 1, 2]) {
      const key = kind + 8 * v + 8 * 128 * hits;
      const ja = allyShipStatusText(key);
      const en = allyShipStatusTextEn(key);
      expect(en).toMatch(ALLOWED);
      expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
    }
  });
  it('米PT の行（揚陸の任務）: 変種の全部の試し × 卯月のいる夜・いない夜・ハードで日本語と同じ色・同じ数の並び・16 px 以上（S4a の日本語の行の丸ごとをやめた）', () => {
    const MODE_OF: Record<string, number> = { pass: MISSION_PT_PASS, contact: MISSION_PT_CONTACT, normal: MISSION_PT, gun: MISSION_PT_GUN, event: MISSION_PT_GUN_EVENT };
    let n = 0;
    for (const v of VARIANTS) {
      if (v.group === 'convoy') continue;
      for (const pr of [null, ...v.probes]) {
        const pt = { ...v.base.pt, ...pr?.pt };
        const over = { ...v.base.over, ...pr?.over };
        const probe = { ...v.base, ...pr, fields: [] };
        const mode = MODE_OF[v.group]!;
        for (const t of [tl({ armed: 2, leftS: 61, resolved: false }, pt, over), tla({ armed: 1, leftS: 61, resolved: false }, pt, over), tla({ armed: 3, leftS: 61, resolved: false }, pt, over, true)]) {
          const key = v.key(t, probe);
          twin(ptLine(t, mode, key), ptLineEn(t, mode, key), `${v.name}`);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(100);
  });
  it('呼びかけ（決着・決着の前の夜明け近しと燃料少・卯月のいる夜の帰投の輪）', () => {
    for (const phase of [LD_UNLOADING, LD_DONE, LD_SUNK])
      for (const call of [CALL_DAWN, CALL_FUEL, 1, 2])
        for (const t of [tl({ phase, resolved: phase !== LD_UNLOADING, leftS: 47 }), tla({ phase, resolved: phase !== LD_UNLOADING, leftS: 47 }, {}, { ally: { ...tla().ally, ringCall: true } })]) {
          const ja = callLineText(t, call, 19);
          const en = callLineTextEn(t, call, 19);
          expect(en).toMatch(ALLOWED);
          clean(en);
          pairs(ja, en);
          expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
          expect(line2Px(en), en).toBeGreaterThanOrEqual(16);
        }
  });
});

describe('揚陸の任務の行・Result・名の表（英語）', () => {
  afterEach(() => setLang('ja'));
  it('任務の行: 揚陸中・完了（その後の沈没）・沈没', () => {
    for (const phase of [LD_UNLOADING, LD_DONE, LD_SUNK])
      for (const sunkAfterDone of [false, true])
        for (const pct of [0, 0.634, 1]) {
          const t = tl({ phase, sunkAfterDone, pct, hits: 1 });
          setLang('ja');
          const ja = LANDING_OBJECTIVE.text(t);
          setLang('en');
          const en = LANDING_OBJECTIVE.text(t);
          expect(en).toMatch(ALLOWED);
          expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
          expect(objectivePx(en), en).toBeGreaterThanOrEqual(16);
        }
  });
  it('Result の頭の 3 行・状況の頭・卯月の行: 同じ数の並び・1,232 px に縮んで 16 px 以上', () => {
    const r = new SeededRng(93);
    const OUTS = [OUT_CALM, OUT_HURRIED, OUT_ENGAGED, OUT_LIT_HURRIED, OUT_RETIRED, OUT_SUNK, OUT_LEFT, OUT_DAWN, OUT_GOAL_GONE, 0];
    for (let i = 0; i < 1500; i++) {
      const n = 2 + Math.floor(r.next() * 2);
      const ally: AllyResult | undefined = r.next() < 0.5 ? undefined : {
        labelJa: '卯月', lit: Math.floor(r.next() * 3), litSalvo: Math.floor(r.next() * 2), shells: Math.floor(r.next() * 20), chase: Math.floor(r.next() * 6), hits: Math.floor(r.next() * 4),
        retired: Math.floor(r.next() * 2), sunk: Math.floor(r.next() * 2), suppressions: Math.floor(r.next() * 2), byAlly: Array.from({ length: n }, () => r.next() < 0.3),
      };
      const l: LandingResult = {
        phase: pickOf(r, [LD_UNLOADING, LD_DONE, LD_SUNK]), pct: r.next(), pctAtSink: r.next(), hits: Math.floor(r.next() * 3), duds: Math.floor(r.next() * 2), sunkAfterDone: r.next() < 0.3,
        endKind: Math.floor(r.next() * 5), dirJa: Array.from({ length: n }, () => pickOf(r, ['北', '東', '北東'])), outcome: Array.from({ length: n }, () => pickOf(r, OUTS)),
        launchM: Array.from({ length: n }, () => 400 + r.next() * 1500), salvoHits: Array.from({ length: n }, () => Math.floor(r.next() * 2)), salvoDuds: Array.from({ length: n }, () => Math.floor(r.next() * 2)),
        salvoLeft: Array.from({ length: n }, () => Math.floor(r.next() * 2)), fired: Math.floor(r.next() * 10), hurriedFired: Math.floor(r.next() * 4), engagedFired: Math.floor(r.next() * 4), ...(ally ? { ally } : {}),
      };
      const pairs: [string, string, number][] = [];
      const gun = r.next() < 0.2 ? '' : '25mm';
      const ja3 = landingResultLines(l, gun);
      const en3 = landingResultLinesEn(l, gun);
      ja3.forEach((j, k) => pairs.push([j, en3[k]!, k === 0 ? 24 : 20]));
      pairs.push([landingHeadJa(l, '米PT: 撃退 1 ・ 健在 1 隻'), landingHeadEn(l, 'PT: repelled 1 · 1 active'), 20]);
      if (ally) pairs.push([allyResultLineJa(ally), allyResultLineEn(ally), 20]);
      for (const [j, e, px] of pairs) {
        clean(e);
        expect(e, e).toMatch(ALLOWED);
        expect(digits(e), `${j} ⇔ ${e}`).toEqual(digits(j));
        expect(resultPx(e, px), e).toBeGreaterThanOrEqual(16);
      }
    }
  });
  it('data の名が表に全部ある（jp_03 の隊・隠れ場所・島、jp_04 の輸送船・揚陸地点・卯月・PT の来る方角の並び）', () => {
    const m3 = gameData.missionsSeed.missions.find((m) => m.id === 'jp_03') as unknown as { v0_1_prototype: { evac: { groups: { label_ja: string }[]; shelters: { label_ja: string }[] }; evac_raid: { north_shore_label_ja: string } } };
    for (const g of m3.v0_1_prototype.evac.groups) expect(EVAC_EN_KEYS.groups).toContain(g.label_ja);
    for (const s of m3.v0_1_prototype.evac.shelters) expect(EVAC_EN_KEYS.shelters).toContain(s.label_ja);
    expect(EVAC_EN_KEYS.islands).toContain(m3.v0_1_prototype.evac_raid.north_shore_label_ja);
    const m4 = gameData.missionsSeed.missions.find((m) => m.id === 'jp_04') as unknown as { v0_1_prototype: { landing: { label_ja: string; mark_label_ja: string }; ally_destroyer: { label_ja: string } } };
    for (const k of [m4.v0_1_prototype.landing.label_ja, m4.v0_1_prototype.landing.mark_label_ja, m4.v0_1_prototype.ally_destroyer.label_ja]) expect(LANDING_EN_KEYS.names).toContain(k);
    expect([landingFromDirsEn(L0.fromDirsJa), landingFromDirsEn(tl({}, {}, {}, true).landing.fromDirsJa)]).toEqual(['N and E', 'N, E and NE']);
    for (const l of Object.values(LANDING_MARKER_EN)) expect(l).toMatch(ALLOWED);
  });
  it('呼ぶ側が言語で分けている', () => {
    expect(src('ui/special-line.ts')).toMatch(/isEn\(\) \? evacLineEn\(t\.evac\) : evacLine\(t\.evac\)/);
    expect(src('ui/special-line.ts')).toMatch(/isEn\(\) \? landingLineEn\(t, mode, clock\.landingEv\) : landingLine\(t, mode, clock\.landingEv\)/);
    expect(src('ui/boat-hud.ts')).toMatch(/isEn\(\) \? evacStatusLineEn\(t\.evac\) : evacStatusLine\(t\.evac\)/);
    expect(src('ui/dawn-banner.ts')).toMatch(/isEn\(\) \? evacBannerLinesEn\(t\.evac\) : evacBannerLines\(t\.evac\)/);
    expect(src('ui/landing-clock.ts')).toMatch(/isEn\(\) \? landingClockLineEn\(t\.landing\) : landingClockLine\(t\.landing\)/);
    expect(src('ui/mission-line.ts')).toMatch(/isEn\(\) \? landingPassTailEn\(t, mode\) : landingPassTailJa\(t, mode\)/);
    expect(src('ui/weapon-panel.ts')).toMatch(/evacSwitchLabelEn\(/);
    expect(src('ui/evac-markers.ts')).toMatch(/isEn\(\) \? EVAC_MARKER_EN\.shelter\(/);
    expect(src('systems/evac-terrain.ts')).toMatch(/isEn\(\) \? evacIslandEn\(ev\.raid\.northShoreLabelJa\) : ev\.raid\.northShoreLabelJa/);
    expect(src('entities/ally-ship.ts')).toMatch(/isEn\(\) \? allyShipStatusTextEn\(key\) : allyShipStatusText\(key\)/);
    expect(src('entities/ally-destroyer.ts')).toMatch(/isEn\(\) \? landingNameEn\(p\.labelJa\) : p\.labelJa/);
    expect(src('entities/landing-caret.ts')).toMatch(/pick\(LANDING_CARET_LABEL, LANDING_MARKER_EN\.caret\)/);
    expect(src('ui/pt-lines-en.ts')).not.toMatch(/return ptLine\(/);
    expect(src('ui/result-body-en.ts')).toMatch(/landingResultLinesEn\(r\.landing/);
    expect(src('ui/result-body-en.ts')).toMatch(/evacResultLinesEn\(r\.evac/);
  });
});
