// 任務の共通の HUD の英語（v0.11.0 S3a）: 英語の組み立て（ui/hud-lines-en・ui/dawn-lines-en・ui/arms-lines の armsCueEn・i18n/en/hud）が、日本語の組み立てと
// 同じ状態で同じ色を返し、英語の字だけで、数が日本語と同じか（行の分かれの取り違えの網）・置き場に収まるか（時計・左上の箱・兵装の上の帯・丸ボタン・2 行目の縮みの下限）・
// data の値（夜明けの空の文・退く敵の呼び名・空襲の機の名・浅瀬の札）が表に全部あるかを見る。字の幅は Menlo の 0.602 em（全角と U+2000 から上は 1 em＝多めに見積もる）。
// ui-config・menu-config は DOM を読むので値は numConst で読む（tsconfig.node の型検査に入れない）。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { AS_T_FALLING, AS_T_INBOUND, AS_T_ORBIT, AS_T_REST, AS_T_RUN } from '../src/core/air-strike';
import { EV_DOWN_EVAC, EV_DOWN_SEAPLANE, EV_DOWN_SORTIE, EV_DOWN_STRIKE, EV_TORP_EMPTY, EV_TORP_NOSHIP, ST_ARC, ST_NONE, ST_RELOAD, ST_SMOKE } from '../src/core/arms-cue';
import type { BoatTelemetry } from '../src/core/boat-motion';
import { createAllyTelemetry } from '../src/core/ally-telemetry';
import { createConvoyTelemetry } from '../src/core/convoy';
import { DAWN_AIR_ENEMY, DAWN_AIR_NONE, DAWN_AIR_OWN, createDawnTelemetry, type DawnTelemetry } from '../src/core/dawn-air';
import { createEngineTelemetry } from '../src/core/engine-trouble';
import { createEvacTelemetry } from '../src/core/evac-telemetry';
import { FF_CHALLENGE, FF_IDLE, FF_OUT_GAVE_UP, FF_OUT_IDENTIFIED, FF_OUT_NONE, FF_STRAFE } from '../src/core/friendly';
import { GUN_SAFE } from '../src/core/gun-battery';
import { createLandingTelemetry } from '../src/core/landing';
import { CALL_DAWN, CALL_EXPENDED, CALL_FUEL, CALL_SUNK } from '../src/core/mission-flow';
import { createPatrolTelemetry } from '../src/core/patrol-air-state';
import { createPtTelemetry } from '../src/core/pt-boats';
import { SP_APPROACH, SP_FLARE_PASS, SP_IDLE, SP_LEAVING, SP_ORBIT, SP_OUT_BOMBED, SP_OUT_LOST, SP_OUT_NONE, SP_RUN } from '../src/core/seaplane';
import { SHALLOW_APPROACHING, SHALLOW_GROUNDED, SHALLOW_INSIDE, SHALLOW_NONE } from '../src/core/shallows';
import { STORM_AHEAD, STORM_INSIDE, STORM_NEAR, STORM_NONE } from '../src/core/storm';
import * as HUD from '../src/i18n/en/hud';
import { armsCueEn, armsCueJa } from '../src/ui/arms-lines';
import { dawnBannerLinesEn, dawnCallLabelEn, strikeLineEn, callLineTextEn } from '../src/ui/dawn-lines-en';
import { callLineText, dawnBannerLines, dawnCallLabel, strikeLine } from '../src/ui/dawn-lines';
import { ADRIFT_LINE, WAITING_LINE, friendlyLine, friendlyResultLine, normalLineJa, seaplaneLine, shallowsLine, stormLine } from '../src/ui/hud-lines';
import { ADRIFT_LINE_EN, WAITING_LINE_EN, airRaidTagEn, friendlyLineEn, friendlyResultLineEn, normalLineEn, seaplaneLineEn, shallowsLineEn, stormLineEn } from '../src/ui/hud-lines-en';
import { airRaidTagJa } from '../src/ui/dawn-lines';
import { gunfireLine, gunfireLineEn } from '../src/ui/gunfire-lines';
import { TG_BLAST, TG_BURNT, TG_FIRE } from '../src/core/transport-gunfire';
import { bearingJa } from '../src/core/briefing';
import { retireDirJa } from '../src/core/dawn-withdraw';
import { dirEn } from '../src/i18n/en/briefing';
import { textWidthPx } from './pt-ui-kit';
import { topLinePx } from './top-line-kit';
import { HUD_WORDS, HUD_WORDS_JA, type HudWordKey, type HudWordStyle } from '../src/config/hud-atlas-config';
import { WEAPON_CUE } from '../src/config/hud-dial-config';
import { HUD_WORDS_EN } from '../src/i18n/en/hud-words';

/** 英語の字（ASCII と · × — → ← − ✓ ° NBSP） */
const ALLOWED = /^[\x20-\x7e·×—→←−✓° \n]*$/;
const digits = (s: string): string[] => (s.match(/\d+/g) ?? []).sort();

/** 2 行目の優先順と文が読む項目だけの中立のテレメトリ（tests/dawn-lines と同じ形） */
function tele(dawn: Partial<DawnTelemetry> = {}, over: Partial<BoatTelemetry> = {}): BoatTelemetry {
  return {
    timeLeftS: 100,
    homeWaiting: false,
    fuelEmpty: false,
    escortEnabled: false,
    escortSunk: false,
    escortDistM: 0,
    escortLagWarnM: 400,
    escortHp: 100,
    planePhase: SP_IDLE,
    planeLocked: false,
    planeOutcome: SP_OUT_NONE,
    planeDx: NaN,
    planeDy: NaN,
    planeWake: false,
    planeWakeKt: 18,
    planeFlareOn: false,
    planeBombAir: false,
    planeBombsDropped: 0,
    planeBombsHit: 0,
    friendlyPhase: FF_IDLE,
    friendlyOutcome: FF_OUT_NONE,
    friendlyPending: false,
    friendlyPasses: 0,
    shallowState: SHALLOW_NONE,
    shallowAheadM: 0,
    shallowSafeKt: 10,
    gunMission: false,
    gunStatus: GUN_SAFE,
    bargesSunk: 0,
    bargesBeached: 0,
    bargesTotal: 0,
    bargesQuota: 0,
    bargeEscapeS: NaN,
    enemySighted: false,
    batteryInArc: false,
    batteryAlerted: false,
    stormState: STORM_NONE,
    stormFast: false,
    stormNorth: true,
    stormSafeKt: 12,
    destroyerSunk: false,
    torpedoesLeft: 2,
    hits: 0,
    shipsSunk: 0,
    shipsTotal: 1,
    transportEnabled: false,
    transportSunk: false,
    pt: createPtTelemetry(),
    convoy: createConvoyTelemetry(),
    engine: createEngineTelemetry(),
    patrol: createPatrolTelemetry(),
    landing: createLandingTelemetry(),
    ally: createAllyTelemetry(),
    evac: createEvacTelemetry(),
    ...over,
    dawn: { ...createDawnTelemetry(), ...dawn },
  } as BoatTelemetry;
}

/** 夜明けの後・敵の制空下（us_01 の値）と味方の制空下（us_02） */
const ENEMY: Partial<DawnTelemetry> = { reached: true, caughtOutside: true, air: DAWN_AIR_ENEMY, strikeEnabled: true, count: 4, fromJa: '東', nameJa: '零式水上観測機', labelJa: '昼の空は敵（日本の水上機）' };
const OWN: Partial<DawnTelemetry> = { reached: true, caughtOutside: true, air: DAWN_AIR_OWN, labelJa: '昼の空は味方（ヘンダーソン基地）' };

/** 日本語と英語の行の組（同じ色・英語の字だけ・数が同じ） */
function samePair(ja: { text: string; color: string } | null, en: { text: string; color: string } | null, at: string): void {
  expect(en === null, at).toBe(ja === null);
  if (!ja || !en) return;
  expect(en.color, at).toBe(ja.color);
  expect(en.text, at).toMatch(ALLOWED);
  expect(digits(en.text), `${at}: ${ja.text} / ${en.text}`).toEqual(digits(ja.text));
}
function sameText(ja: string, en: string, at: string): void {
  expect(en, at).toMatch(ALLOWED);
  expect(digits(en), `${at}: ${ja} / ${en}`).toEqual(digits(ja));
}

describe('2 行目の英語は日本語と同じ分かれ・同じ色・同じ数（v0.11.0 S3a）', () => {
  it('味方機・味方機の結果', () => {
    for (const phase of [FF_CHALLENGE, FF_STRAFE])
      for (const pending of [false, true])
        for (const passes of [0, 2])
          for (const shallow of [SHALLOW_NONE, SHALLOW_APPROACHING, SHALLOW_INSIDE])
            for (const storm of [false, true]) {
              const t = tele({}, { friendlyPhase: phase, friendlyPending: pending, friendlyPasses: passes, shallowState: shallow, shallowAheadM: 230 });
              samePair(friendlyLine(t, 4, 5, storm), friendlyLineEn(t, 4, 5, storm), `ff ${phase} ${pending} ${passes} ${shallow} ${storm}`);
            }
    for (const out of [FF_OUT_IDENTIFIED, FF_OUT_GAVE_UP]) {
      const t = tele({}, { friendlyOutcome: out, friendlyPasses: 3 });
      samePair(friendlyResultLine(t), friendlyResultLineEn(t), `ff result ${out}`);
    }
  });
  it('夜の水上機', () => {
    for (const phase of [SP_APPROACH, SP_FLARE_PASS, SP_ORBIT, SP_RUN, SP_LEAVING])
      for (const locked of [false, true])
        for (const wake of [false, true])
          for (const out of [SP_OUT_LOST, SP_OUT_BOMBED])
            for (const bomb of [false, true])
              for (const flare of [false, true])
                for (const sunk of [false, true]) {
                  const t = tele({}, { planePhase: phase, planeLocked: locked, planeWake: wake, planeOutcome: out, planeBombAir: bomb, planeFlareOn: flare, destroyerSunk: sunk, planeBombsDropped: 2, planeBombsHit: 1, batteryInArc: true, batteryAlerted: sunk });
                  samePair(seaplaneLine(t, 7, 3, flare), seaplaneLineEn(t, 7, 3, flare), `plane ${phase} ${locked} ${wake} ${out} ${bomb} ${flare} ${sunk}`);
                }
  });
  it('暴風・浅瀬・魚雷の決着待ち・漂流', () => {
    for (const st of [STORM_NEAR, STORM_INSIDE]) for (const warn of [false, true]) samePair(stormLine(tele({}, { stormState: st }), warn, 350), stormLineEn(tele({}, { stormState: st }), warn, 350), `storm ${st} ${warn}`);
    for (const sh of [SHALLOW_NONE, SHALLOW_APPROACHING, SHALLOW_INSIDE, SHALLOW_GROUNDED]) samePair(shallowsLine(tele({}, { shallowState: sh }), 4), shallowsLineEn(tele({}, { shallowState: sh }), 4), `shallow ${sh}`);
    samePair(WAITING_LINE, WAITING_LINE_EN, 'waiting');
    samePair(ADRIFT_LINE, ADRIFT_LINE_EN, 'adrift');
  });
  it('平常の行（頭の「空襲下」・撃沈 N/M・輸送船・暴風の予報）', () => {
    for (const dawn of [{}, ENEMY, OWN])
      for (const ships of [1, 3])
        for (const transport of [false, true])
          for (const storm of [STORM_NONE, STORM_AHEAD])
            for (const north of [false, true]) {
              const t = tele(dawn, { hits: 2, shipsSunk: 1, shipsTotal: ships, transportEnabled: transport, transportSunk: north, stormState: storm, stormNorth: north });
              sameText(normalLineJa(t, 700, airRaidTagJa(t)), normalLineEn(t, 700), `normal ${ships} ${transport} ${storm} ${north}`);
              expect(airRaidTagEn(t) === '').toBe(airRaidTagJa(t) === '');
            }
  });
  it('呼びかけの行（理由の頭・夜明けの後の頭・大発の任務）', () => {
    for (const call of [CALL_FUEL, CALL_DAWN, CALL_SUNK, CALL_EXPENDED])
      for (const gun of [false, true])
        for (const dawn of [{}, ENEMY, OWN]) {
          const t = tele(dawn, { gunMission: gun });
          sameText(callLineText(t, call, 12), callLineTextEn(t, call, 12), `call ${call} ${gun}`);
          const air = t.dawn.reached ? t.dawn.air : DAWN_AIR_NONE;
          expect(dawnCallLabelEn(call, gun, air) === '').toBe(dawnCallLabel(call, gun, air) === '');
        }
  });
  it('夜明けの空襲の行（落下・爆撃進路・接近・旋回・波の合間・僚艇・岸へ逃げる大発・昼の任務の追撃）', () => {
    for (const threat of [AS_T_FALLING, AS_T_RUN, AS_T_INBOUND, AS_T_ORBIT, AS_T_REST])
      for (const toEscort of [false, true])
        for (const arc of [false, true])
          for (const day of [false, true])
            for (const escort of [false, true])
              for (const barges of [0, 2]) {
                const t = tele({ ...ENEMY, threat, toEscort, fallingArc: arc, dayStart: day, plane: 1, bombsLeft: 3, inboundDistM: 2340, restS: 12.2, bargesRunning: barges, bargesHidden: 3 }, { escortEnabled: escort, escortHp: 64, shallowState: SHALLOW_APPROACHING });
                for (const hit of [false, true]) for (const landed of [false, true]) samePair(strikeLine(t, 4, true, hit, landed), strikeLineEn(t, 4, true, hit, landed), `strike ${threat} ${toEscort} ${arc} ${day} ${escort} ${barges} ${hit} ${landed}`);
              }
  });
  it('夜明けの帯・左上の時計・退いた後の 3 行目', () => {
    const cases: [Partial<DawnTelemetry>, Partial<BoatTelemetry>][] = [
      [ENEMY, {}],
      [{ ...ENEMY, vip: true }, { escortEnabled: true }],
      [OWN, {}],
      [{ ...OWN, ships: 'retire', forceJa: '東京急行', retireJa: '北' }, {}],
      [{ ...OWN, ships: 'retire', forceJa: '東京急行', retireJa: '北' }, { torpedoesLeft: 0 }],
      [{ ...ENEMY, ships: 'retire', forceJa: '日本の艦隊', retireJa: '東' }, {}],
      [{ ...OWN, ships: 'hide' }, { bargesTotal: 6, bargesSunk: 1 }],
    ];
    for (const [d, o] of cases) {
      const t = tele(d, o);
      const ja = dawnBannerLines(t);
      const en = dawnBannerLinesEn(t);
      expect(en.length).toBe(ja.length);
      en.forEach((l, i) => sameText(ja[i]!, l, `banner ${i}`));
    }
  });
  it('輸送船を砲で沈める出来事（us_02 の既定の Elco 80 の 40mm で出る）', () => {
    for (const k of [TG_FIRE, TG_BLAST, TG_BURNT]) samePair(gunfireLine(k), gunfireLineEn(k), `gunfire ${k}`);
  });
  it('爆弾の残りは単数・複数（1 bomb left）', () => {
    expect(HUD.strikeOrbitEn(0, 1)).toContain('1 bomb left');
    expect(HUD.strikeOrbitEn(0, 3)).toContain('3 bombs left');
  });
  it('方角の英語: bearingJa（全周）と retireDirJa（4 方向 × 左右反転）の出す語は全部英語の表にある（日本語に戻らない）', () => {
    const words = new Set<string>();
    for (let d = 0; d < 360; d++) words.add(bearingJa(d));
    for (const e of ['north', 'south', 'east', 'west'] as const) for (const m of [false, true]) words.add(retireDirJa(e, m));
    for (const w of words) expect(dirEn(w), w).toMatch(/^[a-z]+$/);
  });
  it('兵装の上の合図（番号ごと・同じ色）', () => {
    for (const code of [EV_TORP_NOSHIP, EV_DOWN_STRIKE, EV_DOWN_EVAC, EV_DOWN_SEAPLANE, EV_DOWN_SORTIE, EV_TORP_EMPTY, ST_ARC, ST_NONE, ST_SMOKE, ST_RELOAD, 999]) samePair(armsCueJa(code, 3), armsCueEn(code, 3), `cue ${code}`);
  });
});

describe('英語の表と data（v0.11.0 S3a）', () => {
  const ms = (gameData.missionsSeed as unknown as { missions: Record<string, unknown>[] }).missions;
  it('夜明けの空の文・退く敵の呼び名・空襲の機の名・浅瀬の札は data の値を全部持つ（表に無いと日本語ではなく一般の語になる）', () => {
    const labels = new Set<string>();
    const forces = new Set<string>();
    const planes = new Set<string>();
    const shoals = new Set<string>(['浅瀬']);
    const enemies = gameData.enemies as unknown as Record<string, unknown>;
    const findName = (id: string): string | undefined => {
      let found: string | undefined;
      const walk = (o: unknown): void => {
        if (found !== undefined || o === null || typeof o !== 'object') return;
        if (Array.isArray(o)) { o.forEach(walk); return; }
        const r = o as Record<string, unknown>;
        if (r['id'] === id && typeof r['name_ja'] === 'string') { found = r['name_ja']; return; }
        Object.values(r).forEach(walk);
      };
      walk(enemies);
      return found;
    };
    for (const m of ms) {
      const da = m['dawn_air'] as { label_ja?: string } | undefined;
      if (da?.label_ja) labels.add(da.label_ja);
      const p = (m['v0_1_prototype'] ?? {}) as Record<string, unknown>;
      const w = p['dawn_withdraw'] as { force_ja?: string } | undefined;
      if (w?.force_ja) forces.add(w.force_ja);
      const st = p['dawn_strike'] as { aircraft_id?: string } | undefined;
      if (st?.aircraft_id) planes.add(findName(st.aircraft_id)!);
      for (const sh of (p['shallows'] as { label_ja?: string }[] | undefined) ?? []) if (sh.label_ja) shoals.add(sh.label_ja);
    }
    expect(labels.size).toBe(13);
    expect([...labels].filter((l) => !HUD.HUD_EN_KEYS.dawnLabels.includes(l))).toEqual([]);
    expect([...forces].filter((f) => !HUD.HUD_EN_KEYS.forces.includes(f))).toEqual([]);
    expect([...planes].filter((n) => !HUD.HUD_EN_KEYS.planes.includes(n))).toEqual([]);
    expect([...shoals].filter((n) => !HUD.SHOAL_LABEL_KEYS.includes(n))).toEqual([]);
    for (const l of labels) expect(HUD.dawnLabelEn(l)).toMatch(ALLOWED);
    for (const f of forces) expect(HUD.forceEn(f)).toMatch(ALLOWED);
    for (const n of planes) expect(HUD.planeNameEn(n)).toMatch(ALLOWED);
    for (const n of shoals) expect(HUD.shoalLabelEn(n)).toMatch(ALLOWED);
  });
  it('表の字の値は英語の字だけ', () => {
    const vals: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') vals.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v !== null && typeof v === 'object') Object.values(v as Record<string, unknown>).forEach(walk);
    };
    for (const [k, v] of Object.entries(HUD)) if (k !== 'HUD_EN_KEYS' && k !== 'SHOAL_LABEL_KEYS' && k !== 'COAST_LABEL_KEYS') walk(v); // 鍵の一覧（日本語の data の値）は除く（v0.11.0 S4a の岸の名も）
    expect(vals.length).toBeGreaterThan(40);
    for (const s of vals) expect(s).toMatch(ALLOWED);
  });
});

describe('英語の置き場（v0.11.0 S3a）', () => {
  it('兵装の上の合図は 22 px で兵装の上の帯の内', () => {
    for (const code of [EV_TORP_NOSHIP, EV_DOWN_STRIKE, EV_DOWN_SEAPLANE, EV_DOWN_SORTIE, EV_TORP_EMPTY, ST_ARC, ST_NONE, ST_SMOKE, ST_RELOAD]) {
      const t = armsCueEn(code, 12).text;
      expect(textWidthPx(t, 22), t).toBeLessThanOrEqual(WEAPON_CUE.leftDx - WEAPON_CUE.rightDx);
    }
  });
  it('右の盤と左の丸の語（1 枚の絵に焼く。config/hud-atlas-config）: 日本語と同じ鍵・英語の字・幅の限りへ縮めても元の 7 割より細くならない', () => {
    expect(Object.keys(HUD_WORDS_EN).sort()).toEqual(Object.keys(HUD_WORDS_JA).sort());
    for (const [k, [px, , max]] of Object.entries(HUD_WORDS) as [HudWordKey, HudWordStyle][]) {
      const en = HUD_WORDS_EN[k];
      if (en !== '') expect(en, k).toMatch(ALLOWED);
      if (max === undefined) continue;
      expect(textWidthPx(HUD_WORDS_JA[k], px), k).toBeLessThanOrEqual(max); // 日本語は縮めない
      expect(max / textWidthPx(en, px), en).toBeGreaterThanOrEqual(0.7);
    }
  });
  it('上の 1 行（22 px）は W 1280 で 2 段までで 16 px 以上（任務で重なりうる一番長い行）', () => {
    const shoal = { shallowState: SHALLOW_APPROACHING };
    // 僚艇は us_01 だけ（砲台なし）・沿岸砲は us_03 と us_07（僚艇なし・us_03 の夜明けは大発が岸へ逃げる）・夜の水上機と味方機は us_02・us_04・us_06（砲台なし）
    const us01 = { escortEnabled: true, escortHp: 100, ...shoal };
    const us03 = { batteryInArc: true, batteryAlerted: false, ...shoal };
    const worst = [
      ...[AS_T_FALLING, AS_T_RUN, AS_T_INBOUND, AS_T_ORBIT, AS_T_REST].flatMap((threat) =>
        [false, true].map((toEscort) => strikeLineEn(tele({ ...ENEMY, threat, toEscort, plane: 3, bombsLeft: 8, inboundDistM: 2400, restS: 59, fallingArc: true }, us01), 9, true, true).text),
      ),
      ...[AS_T_INBOUND, AS_T_ORBIT, AS_T_REST].flatMap((threat) => [0, 3].map((b) => strikeLineEn(tele({ ...ENEMY, threat, plane: 3, bombsLeft: 8, inboundDistM: 2400, restS: 59, bargesRunning: b }, us03), 9, true, false).text)),
      ...[SP_APPROACH, SP_FLARE_PASS, SP_ORBIT, SP_RUN].flatMap((phase) => [false, true].map((locked) => seaplaneLineEn(tele({}, { planePhase: phase, planeLocked: locked, planeWake: true, planeFlareOn: true, planeBombsDropped: 2, ...shoal }), 99, 9, true).text)),
      ...[FF_CHALLENGE, FF_STRAFE].map((phase) => friendlyLineEn(tele({}, { friendlyPhase: phase, friendlyPasses: 1, ...shoal }), 5, 9, true).text),
      normalLineEn(tele(ENEMY, { hits: 12, shipsSunk: 2, shipsTotal: 3, transportEnabled: true, stormState: STORM_AHEAD }), 2400),
    ];
    for (const s of worst) {
      expect(topLinePx(s), s).toBeGreaterThanOrEqual(16);
    }
  });
});
