// 計器の値を書く所（v0.13.20。ui/hud-view-mission・mission-desk・systems/strike-feed の狙った艦）: 目で見えていない敵を漏らさない・見つかり方の段の強さの順・守る速さの上限・
// 「減速」の板は 5 秒で上の 1 行へ・着くまでの秒は撃った時に見えていた艦だけ。殴り込みの側は tests/hud-view-raid。
import { describe, expect, it } from 'vitest';
import { PLANE_ORDER_M } from '../src/config/hud-sea-config';
import { HUD_COLOR_WARN } from '../src/config/hud-text-config';
import { createArmsTelemetry } from '../src/core/arms-cue';
import { AS_T_RUN } from '../src/core/air-strike';
import type { BoatTelemetry } from '../src/core/boat-telemetry';
import { DAWN_AIR_ENEMY, createDawnTelemetry } from '../src/core/dawn-air';
import { createEngineTelemetry, ENGINE_FINAL } from '../src/core/engine-trouble';
import { createEvacTelemetry } from '../src/core/evac-telemetry';
import { createHudTelemetry, TARGET_DESTROYER, type HudTelemetry } from '../src/core/hud-telemetry';
import {
  CLOCK_DAWN, CLOCK_RAID, CLOCK_RESCUE, STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_SAFE, STEALTH_SEEN, STEALTH_SMOKE, WAVE_NEXT, createHudView, type HudView,
} from '../src/core/hud-view';
import { CALL_FUEL } from '../src/core/mission-flow';
import { SP_APPROACH } from '../src/core/seaplane';
import { SHALLOW_APPROACHING, SHALLOW_INSIDE, SHALLOW_NONE } from '../src/core/shallows';
import { STORM_NEAR } from '../src/core/storm';
import { LineBuffer } from '../src/ui/line-buffer';
import { LINE_NONE, TONE_SLOW } from '../src/ui/line-level';
import { MissionDesk } from '../src/ui/mission-desk';
import { MISSION_NORMAL, MISSION_PT_PASS, MISSION_SHALLOWS, MISSION_STORM_WARN, MISSION_STRIKE } from '../src/ui/mission-mode';
import { tele } from './pt-ui-kit';

interface Setup { durationS: number; tubes: number; smokeTotalS: number; smokeCoolTotalS: number; identifyTotalS: number; tally: boolean; fleetClears: boolean }
const load = async (d: string, m: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ ['..', 'src', d, m].join('/'))) as Record<string, unknown>;
const { writeMissionView } = (await load('ui', 'hud-view-mission')) as unknown as { writeMissionView(v: HudView, t: BoatTelemetry, s: Setup): void };
const { StrikeFeed } = (await load('systems', 'strike-feed')) as unknown as { StrikeFeed: new (w: unknown, t: HudTelemetry) => { refresh(b: BoatTelemetry): void; struck(x: number, y: number): void } };

const SETUP: Setup = { durationS: 200, tubes: 4, smokeTotalS: 12, smokeCoolTotalS: 30, identifyTotalS: 5, tally: true, fleetClears: false };
function mission(over: Partial<BoatTelemetry> = {}, h: Partial<HudTelemetry> = {}): BoatTelemetry {
  return tele({}, {
    hud: { ...createHudTelemetry(), silentKt: 10, cruiseKt: 25, maxKt: 39, ...h }, arms: createArmsTelemetry(), radar: { enabled: false, contacts: 0, blips: [] } as unknown as BoatTelemetry['radar'],
    speedMps: 0, headingDeg: 0, homeDx: 0, homeDy: -2000, enemyDx: 0, enemyDy: -700, detectRangeM: 600, hp: 100, hpMax: 100, crewAlive: 12, fuel01: 1, fuelNeed01: 0.3, callFlags: 0,
    smokeLeftS: 0, smokeCooldownS: 0, shipsTotal: 2, shipsSunk: 1, transportEnabled: true, transportSunk: false, planeWake: false, planeWakeKt: 14, atHome: false, ...over,
  });
}
const view = (t: BoatTelemetry, s = SETUP, v = createHudView()): HudView => {
  writeMissionView(v, t, s);
  return v;
};

describe('任務の計器の値', () => {
  it('見えていない敵の方位と「そば」は出さない（enemyDx は見えていなくても一番近い艦を指す）', () => {
    const blind = view(mission({ enemySighted: false, enemyDy: -300 }));
    expect([Number.isNaN(blind.enemyDeg), blind.stealth]).toEqual([true, STEALTH_SAFE]);
    const seen = view(mission({ enemySighted: true, enemyDy: -700 }));
    expect([seen.enemyDeg, seen.stealth]).toEqual([0, STEALTH_NEAR]); // 600 × 1.3 の内
    expect(view(mission({ enemySighted: true, enemyDy: -800 })).stealth).toBe(STEALTH_SAFE);
  });
  it('見つかり方の段: 照明弾 ＞ 探照灯 ＞ 見つかった ＞ 煙幕 ＞ そば（殴り込みと同じ順）。相手がもういなければ、どれも出さない', () => {
    const s = (o: Partial<BoatTelemetry>): number => view(mission({ enemySighted: true, ...o })).stealth;
    expect(s({ playerDetected: true })).toBe(STEALTH_SEEN);
    expect(s({ hiddenBySmoke: true })).toBe(STEALTH_SMOKE);
    expect(s({ playerDetected: true, hiddenBySmoke: true })).toBe(STEALTH_SEEN);
    expect(s({ playerDetected: true, illuminated: true })).toBe(STEALTH_LIT);
    expect(s({ playerDetected: true, illuminated: true, hiddenBySmoke: true })).toBe(STEALTH_SEEN);
    expect(s({ playerDetected: true, illuminated: true, starLit: true })).toBe(STEALTH_FLARE);
    const none = view(mission({ enemySighted: true, playerDetected: true, destroyerSunk: true }));
    expect([none.stealth, none.detectM]).toEqual([STEALTH_CLEAR, 0]);
  });
  it('見つかったまま煙に入っても「発見された！」のまま、見失うまでの残りが縮み、煙は印だけ（smoked）。見失われてから灰の「煙幕の中」', () => {
    const at = (det: boolean, hold01: number): HudView => view(mission({ playerDetected: det, hiddenBySmoke: true }, { hold01 }));
    for (const h of [1, 0.6, 0.1]) expect([at(true, h).stealth, at(true, h).hold01, at(true, h).smoked]).toEqual([STEALTH_SEEN, h, true]);
    expect([at(false, 0).stealth, at(false, 0).smoked]).toEqual([STEALTH_SMOKE, true]);
    expect(view(mission({ playerDetected: true, hiddenBySmoke: false })).smoked).toBe(false);
  });
  it('機の「減速」の輪は、艦に見つかっていなくて機が 3,000 m の内の時だけ', () => {
    const plane = (o: Partial<BoatTelemetry>): number => view(mission({ planePhase: SP_APPROACH, planeLocked: false, planeWake: true, planeWakeKt: 18, planeDistM: 2900, ...o })).limitKt;
    expect(plane({})).toBe(18);
    expect(plane({ planeDistM: PLANE_ORDER_M + 1 })).toBeNaN();
    expect(plane({ playerDetected: true })).toBeNaN();
    expect([plane({ illuminated: true }), plane({ starLit: true })]).toEqual([NaN, NaN]);
  });
  it('上限を超えた印: ふつうは超えてから、浅瀬の中だけは 1 kt 手前から。浅瀬の輪は、守って警告が消えた後も覚え（hud.reef）がある間は残る', () => {
    const kt = (k: number): number => k * 0.514444;
    const storm = (k: number): HudView => view(mission({ stormState: STORM_NEAR, stormSafeKt: 18, speedMps: kt(k) }));
    expect([storm(17.9).over, storm(18.2).over]).toEqual([false, true]);
    const reef = (k: number, state: number, keep = false, near = false): HudView => view(mission({ shallowState: state, shallowSafeKt: 15, speedMps: kt(k) }, { reef: keep, reefNear: near }));
    expect([reef(13.4, SHALLOW_INSIDE).over, reef(13.6, SHALLOW_INSIDE).over]).toEqual([false, true]);
    expect([reef(14.5, SHALLOW_NONE).limitKt, reef(14.5, SHALLOW_NONE, true).limitKt, reef(14.5, SHALLOW_NONE, true).over]).toEqual([NaN, 15, false]);
    expect(view(mission()).over).toBe(false);
    // 艇首がもうそれた浅瀬: 輪は琥珀のまま残り、全速でも「超えている」とは言わない（板も静まる）。まだ先にあれば赤い
    const away = reef(39, SHALLOW_NONE, true, false);
    expect([away.limitKt, away.over, away.overKt]).toEqual([15, false, NaN]);
    const ahead = reef(39, SHALLOW_NONE, true, true);
    expect([ahead.limitKt, ahead.over, ahead.overKt]).toEqual([15, true, 15]);
    // ほかの上限（暴風 18 kt）を超えていれば、覚えだけの浅瀬があってもそちらで言う
    const both = view(mission({ stormState: STORM_NEAR, stormSafeKt: 18, shallowState: SHALLOW_NONE, shallowSafeKt: 15, speedMps: kt(30) }, { reef: true }));
    expect([both.limitKt, both.over, both.overKt]).toEqual([15, true, 18]);
  });
  it('燃料切れの漂流では「帰れ」と急かさない。沈めば機銃の盤も眠る', () => {
    expect(view(mission({ callFlags: CALL_FUEL, fuelEmpty: true })).goHome).toBe(false);
    // 敵艦隊がいなくなれば終わる任務（us_02）: みな沈んだか去った後の 2 秒も急かさない。輸送船が残っていれば急かす
    const home = (o: Partial<BoatTelemetry>, fleetClears = true): boolean => view(mission({ callFlags: CALL_FUEL, transportEnabled: true, ...o }), { ...SETUP, fleetClears }).goHome;
    expect([home({}), home({ destroyerSunk: true }), home({ destroyerSunk: true, transportSunk: true }), home({ destroyerSunk: true, transportSunk: true }, false)]).toEqual([true, true, false, true]);
    expect([view(mission()).gunOk, view(mission({ hp: 0 })).gunOk]).toEqual([true, false]);
    expect([home({}), home({ hp: 0 })]).toEqual([true, false]); // 沈んだ艇を家へ急かさない
  });
  it('守る速さの上限はいちばん低い物。機関の限界は巡航まで', () => {
    expect(view(mission()).limitKt).toBeNaN();
    expect(view(mission({ stormState: STORM_NEAR, stormSafeKt: 18, shallowState: SHALLOW_APPROACHING, shallowSafeKt: 12 })).limitKt).toBe(12);
    expect(view(mission({ stormState: STORM_NEAR, stormSafeKt: 18, shallowState: SHALLOW_NONE })).limitKt).toBe(18);
    expect(view(mission({ engine: { ...createEngineTelemetry(), on: true, stage: ENGINE_FINAL, heat: 0.95 } })).limitKt).toBe(25);
  });
  it('時計の種類（夜明け・救助・空襲）と、過ぎた後は数え上げ。燃料の呼びかけで帰る段', () => {
    expect([view(mission()).clockKind, view(mission()).clockS]).toEqual([CLOCK_DAWN, 100]);
    expect(view(mission({ rescue: {} as BoatTelemetry['rescue'] })).clockKind).toBe(CLOCK_RESCUE);
    const day = view(mission({ dawn: { ...createDawnTelemetry(), dayStart: true, reached: true, daylightS: 12.8, air: DAWN_AIR_ENEMY, strikeEnabled: true } }));
    expect([day.clockKind, day.clockPast, day.clockS, day.clockHot]).toEqual([CLOCK_RAID, true, 12, true]);
    const home = view(mission({ callFlags: CALL_FUEL }));
    expect([home.goHome, home.fuelWarn, home.homeDeg]).toEqual([true, true, 0]);
    expect(view(mission({ callFlags: CALL_FUEL, atHome: true })).goHome).toBe(false);
  });
  it('jp_03: 見つかり方の代わりに次の波と 3 隻の HP。帰投地点の方位は出さない', () => {
    const evac = { ...createEvacTelemetry(6), enabled: true, nextWaveS: 37, control: 3, nextSwitch: 4 };
    evac.hp.set([60, 20, -1]);
    const v = view(mission({ evac }));
    expect([v.waveState, v.waveS, [...v.squadHp], v.nextSquad, Number.isNaN(v.homeDeg), v.stealth]).toEqual([WAVE_NEXT, 37, [60, 20, -1], 4, true, STEALTH_CLEAR]);
  });
});

describe('命令の板と上の 1 行（ui/mission-desk）', () => {
  const desk = (): { b: LineBuffer; d: MissionDesk; run: (mode: number, s: number, t?: BoatTelemetry) => void } => {
    const b = new LineBuffer();
    const d = new MissionDesk(b);
    const v = createHudView();
    return { b, d, run: (mode, s, t = mission()) => { for (let i = 0; i < s * 60; i++) d.update(mode, t, v, 1 / 60); } };
  };
  it('「減速」の琥珀の板は 5 秒で上の 1 行の琥珀へ移る。浅瀬（座礁＝任務の終わり）は守るまで板のまま', () => {
    const { b, d, run } = desk();
    b.setText('暴風の中 ・ 18 kt 以下に減速！').setColor(HUD_COLOR_WARN);
    run(MISSION_STORM_WARN, 4);
    expect(d.act).toContain('18 kt 以下に減速');
    expect(d.red).toBe(false);
    run(MISSION_STORM_WARN, 2);
    expect([d.act, d.tone]).toEqual(['', TONE_SLOW]);
    expect(d.line).toContain('減速');
    b.setText('浅瀬 100 m 前方 ・ 12 kt 以下に減速！');
    run(MISSION_SHALLOWS, 20);
    expect(d.act).not.toBe('');
  });
  it('爆弾と米PT の航過は赤い板。ふだんの集計（命中 0・輸送船 健在）はどこにも出さない', () => {
    const { b, d, run } = desk();
    b.setText('米PT 航過！ ・ 南東へ全速で転舵').setColor(HUD_COLOR_WARN);
    run(MISSION_PT_PASS, 1);
    expect([d.act, d.red]).toEqual(['南東へ全速で転舵', true]);
    b.setText('爆撃進路！ 投下で転舵 ・ 2 番機').setColor(HUD_COLOR_WARN);
    run(MISSION_STRIKE, 1, mission({ dawn: { ...createDawnTelemetry(), threat: AS_T_RUN } }));
    expect(d.act).toContain('転舵');
    expect(d.red).toBe(true);
    b.setText('命中 0 ・ 輸送船 健在').setColor('#fff');
    run(MISSION_NORMAL, 1);
    expect([d.act, d.line, d.kind]).toEqual(['', '', LINE_NONE]);
  });
});

describe('走っている魚雷の狙った艦と秒（systems/strike-feed）', () => {
  const ship = (x: number, y: number): Record<string, unknown> => ({ state: { x, y, headingDeg: 90, speedMps: 0 }, sinking: false, out: false, hitsTaken: 0, spec: { hitsToSink: 2 } });
  const world = (): { w: Record<string, never> & { torpedoes: { remaining: number; activeCount: number }; stepTimeS: number }; a: Record<string, unknown>; t: HudTelemetry; f: InstanceType<typeof StrikeFeed> } => {
    const a = ship(0, -800);
    const g = { ships: [a, ship(700, 0)], hitBy: -1, transportIndex: -1, kits: { classes: ['destroyer', 'destroyer'] } };
    const w = { boat: { state: { x: 0, y: 0, headingDeg: 3, speedMps: 0 } }, destroyers: g, torpedoes: { capacity: 4, remaining: 4, activeCount: 0 }, setup: { torpedoParams: { speedMps: 16 }, timeScale: 5 }, stepTimeS: 0, visRange2: 1000 ** 2, hunt: null, pts: null };
    const t = createHudTelemetry();
    return { w: w as never, a, t, f: new StrikeFeed(w, t) };
  };
  it('撃った時に見えていた、艇首に一番近い艦。秒は会合まで（外れる狙いでも出す＝当たるかを言わない）。沈めば消える', () => {
    const { w, a, t, f } = world();
    f.refresh(mission({ enemySighted: true }));
    w.torpedoes.remaining = 2;
    w.torpedoes.activeCount = 2;
    f.refresh(mission({ enemySighted: true }));
    expect([t.aimOn, t.aimX, t.aimY]).toEqual([true, 0, -800]);
    expect(t.runLeftS).toBeCloseTo(800 / 16 / 5, 6);
    w.stepTimeS = 4;
    f.refresh(mission({ enemySighted: true }));
    expect(t.runLeftS).toBeCloseTo(6, 6);
    a['hitsTaken'] = 2;
    f.struck(10, -790);
    f.refresh(mission({ enemySighted: true }));
    expect([t.hitSeq, t.hitN, t.hitOf, t.hitX, t.hitY]).toEqual([1, 2, 2, 10, -790]);
    a['sinking'] = true;
    f.refresh(mission({ enemySighted: true }));
    expect([t.sinkSeq, t.sinkKind, t.aimOn, Number.isNaN(t.runLeftS)]).toEqual([1, TARGET_DESTROYER, false, true]);
  });
  it('どの見えている艦からも 45 度より外れた向きへ撃てば、狙った艦は無い（離れていく魚雷に秒を出さない）。30 度なら出す', () => {
    for (const [deg, on] of [[180, false], [30, true]] as const) {
      const { w, t, f } = world();
      (w as unknown as { boat: { state: { headingDeg: number } } }).boat.state.headingDeg = deg;
      w.torpedoes.remaining = 2;
      w.torpedoes.activeCount = 2;
      f.refresh(mission({ enemySighted: true }));
      expect([t.aimOn, Number.isNaN(t.runLeftS)]).toEqual([on, !on]);
    }
  });
  it('艦が見えていない時に撃っても、秒も艦も出さない', () => {
    const { w, t, f } = world();
    w.torpedoes.remaining = 3;
    w.torpedoes.activeCount = 1;
    f.refresh(mission({ enemySighted: false }));
    expect([t.aimOn, Number.isNaN(t.runLeftS), t.running]).toEqual([false, true, 1]);
  });
});
