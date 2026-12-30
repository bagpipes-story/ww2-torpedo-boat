// 2 行目の文の本物の束（v0.13.20。tests/line-corpus）: 任務ごとの形のテレメトリを、シード付きの乱数で欄を動かしながら本物の組み立て（ui/mission-line の MissionLine と、その下の行の関数の全部）に渡し、
// 出た文・色・モードと「今まさに危ない」を集める。殴り込みは出来事の全部（ui/raid-lines・raid-lines-en）。字は描かない（ui/line-buffer）。MissionLine は DOM を読む設定を import するので動的に読む。
import { gameData } from '../src/config/game-data';
import type { BoatTelemetry } from '../src/core/boat-telemetry';
import { createDawnTelemetry } from '../src/core/dawn-air';
import { createEvacTelemetry } from '../src/core/evac-telemetry';
import { SeededRng } from '../src/core/rng';
import { setLang, type Lang } from '../src/i18n/lang';
import { tele } from './pt-ui-kit';

export interface CorpusLine { readonly mission: string; readonly mode: number; readonly color: string; readonly danger: boolean; readonly text: string }
interface Buf { text: string; color: string }
interface Line { mode: number; refresh(t: BoatTelemetry, now: number): void }
type Any = Record<string, unknown>;

const MISSIONS = ['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_04', 'jp_05'] as const;

/** 欄の動かし方（1 歩ごとに確率 p で選び直す）。seq の付く欄は 1 つ進める */
function walker(r: SeededRng): { set: (o: Any, k: string, xs: readonly unknown[], p?: number) => void; num: (o: Any, k: string, a: number, b: number, p?: number) => void; inc: (o: Any, k: string, p?: number) => boolean; on: (p: number) => boolean } {
  const on = (p: number): boolean => r.next() < p;
  return {
    on,
    set: (o, k, xs, p = 0.12) => { if (on(p)) o[k] = xs[Math.floor(r.next() * xs.length)]; },
    num: (o, k, a, b, p = 0.4) => { if (on(p)) o[k] = a + r.next() * (b - a); },
    inc: (o, k, p = 0.06) => { if (!on(p)) return false; o[k] = (o[k] as number) + 1; return true; },
  };
}

function base(m: string): BoatTelemetry {
  const jp = m.startsWith('jp');
  const pt = m === 'jp_01' || m === 'jp_04' || m === 'jp_05' || m === 'us_07';
  const t = tele({ enabled: pt }, {
    hits: 0, shipsSunk: 0, shipsTotal: 1, torpedoUnder: 0, smokeBarrage: 0, torpedoesShotDown: 0, transportGunSeq: 0, transportGunKind: 0, transportEnabled: m === 'us_02' || m === 'us_06', transportSunk: false, torpedoesLeft: 2, hp: 100, planeWake: false, planeWakeKt: 18, planeFlareOn: false, planeBombAir: false,
    planeBombsDropped: 0, planeBombsHit: 0, planeDistM: 900, friendlyPending: false, friendlyPasses: 0, friendlyLeftS: 5, escortHp: 90, escortHpMax: 90, escortEnabled: m === 'us_01', gunMission: m === 'us_03',
    gunFast: false, gunSteadyKt: 13, gunRangeM: 600, gunEffectiveM: 300, gunReloadLeftS: 0, gunTargetM: 250, bargesQuota: 3, bargesTotal: m === 'us_03' ? 5 : 0, bargeHint: m === 'us_03' ? '大発は南の岸沿いを東から' : '',
    stormGapM: 600, stormNorth: true, enemyDx: 300, enemyDy: -400, destroyerSunk: false, callFlags: 0, playerDetected: false, headingDeg: 40, rudder: 0,
    radar: { enabled: m === 'us_04' || m === 'us_05' || m === 'us_06', shipRangeM: 4000, sweeps: 1, contacts: 0, nearestM: 2000, firstS: NaN, firstX: 900, firstY: 400, firstFromX: 3000, firstFromY: 3000, newCount: 0, newX: 900, newY: 100, lostCount: 0, lostX: 5900, lostY: 300, fromX: 3000, fromY: 3000, widthM: 6000, eastJa: m === 'us_05' ? 'スリガオ海峡' : 'ビラ', eastOneWay: m === 'us_05', blips: [], boatX: 0, boatY: 0 },
    strait: { enabled: m === 'us_04' || m === 'us_05', eyeRange2: 1e6, bowOnMask: 0, bowOnM: 900, bowOnPicket: false },
    transit: { enabled: m === 'us_04' },
  } as unknown as Partial<BoatTelemetry>);
  const o = t as unknown as Any;
  o['dawn'] = { ...createDawnTelemetry(), inboundDistM: 2700, restS: 12, plane: 0, bombsLeft: 8, air: 1, strikeEnabled: true, count: 4, fromJa: '東', nameJa: jp ? 'F6F ヘルキャット' : '零式水上観測機', labelJa: jp ? '昼の空は敵（米艦載機）' : '昼の空は敵（日本の水上機）' };
  if (m === 'us_06') o['anchor'] = { stage: [0, 0], reason: [0, 0], noticedAtS: [NaN, NaN], underwayAtS: [NaN, NaN], noticedCount: 0, underwayCount: 0, backdropOn: false, backdropS: 0, heldShots: 0, heldHits: 0, seenMask: 0 };
  if (m === 'us_05') o['recon'] = { stage: 0, radioBroken: false, trackedS: 0, trackLeftS: 12, seenAtS: NaN, seenCount: 0, sentAtS: NaN, pendingAtS: NaN, radioBrokenAtS: NaN, relayedAtS: NaN, draws: 0, eventCount: 0, events: 0, relayDx: 700, relayDy: 300, relayRadiusM: 150, relayJa: '隣の分隊', identifyJa: '戦艦', fleetJa: '北へ 20 ノット', capHits: 0, capHitN: 0, capHitJa: '戦艦', capSeen: new Uint8Array(7) };
  if (m === 'us_07') {
    o['ptNames'] = { nameJa: 'Sボート', sunkJa: '沈没' };
    o['rescue'] = { capacity: 20, objective: 40, total: 60, fitchJa: 'フィッチ', corryJa: 'コリー', fitchRingM: 90, pickupMaxKt: 5, coverM: 1700, aboard: 0, delivered: 0, deliveredAtReturn: 0, onWater: 60, lostShell: 0, byOthers: 0, lostSunk: 0, objectiveReached: false, timeUp: false, picking: false, transferring: false, pickSeq: 0, pickRun: 0, transferSeq: 0, transferRun: 0, shellSeq: 0, nearDx: 100, nearDy: 100, nearCount: 5, fitchDx: 900, fitchDy: -900, minesSeen: 0, minesBlown: 0, mineSeenSeq: 0, mineDx: 60, mineDy: 90, mineBlowSeq: 0, sboatRetreated: 0, sboatRetreatSeq: 0, sboatCovered: 0, seaShellSeq: 0, wave2Seq: 0, wave2Count: 2, wave2Dx: 900, wave2Dy: 500, friendlySeq: 0, friendlyCount: 2, friendlyPicked: 0, friendlyJa: 'PT', batteryDx: [900], batteryDy: [900], batteryInArc: [0], batteryFired: [0] };
  }
  if (m === 'jp_01') Object.assign(t.convoy, { enabled: true, total: 3, afloat: 3, leftM: 1400, nearestDx: 300, nearestDy: 200, nearestM: 360, fromDirJa: '北東' });
  if (m === 'jp_01') Object.assign(t.gunboat, { enabled: true, labelJa: '隼艇', hp: 60, maxHp: 60 });
  if (m === 'jp_05') t.engine.on = true;
  if (m === 'jp_02') Object.assign(t.patrol, { enabled: true, planes: 1, bearingDeg: 40, distM: 1500, countdownS: 4, orbitLeftS: 9, nextPassS: 20, wakeLeftS: 5, plane: 0, quietKt: 13, wakeDetectM: 4200, lockM: 900, nearM: 900 });
  if (m === 'jp_04') Object.assign(t.landing, { enabled: true, unloadS: 100, hitsToSink: 2, salvoCount: 2, total: 2, fromDirsJa: '北と東', hurriedM: 700, leftS: 60 });
  if (m === 'jp_04') Object.assign(t.ally, { enabled: true, labelJa: '卯月' });
  if (m === 'jp_03') {
    const g = gameData.missionsSeed as unknown as { missions: { id: string; evacuation?: { shelters: { label_ja: string }[]; groups: { label_ja: string }[] } }[] };
    const ev = g.missions.find((x) => x.id === 'jp_03')?.evacuation;
    const names = ev ? ev.shelters.map((s) => s.label_ja) : ['西の壕', '中の壕', '東の壕', '屋我地の陰（東）'];
    o['evac'] = Object.assign(createEvacTelemetry(6), { enabled: true, groupLabels: [1, 2, 3, 4, 5, 6].map((n) => `第${n}隊`), shelterLabels: names, shelterCover: names.map((n) => /陰/.test(n)), total: 18, quota: 6, historical: 5, durationS: 240, leadS: 12, fromJa: '南', dawnPlanes: 4, survivors: 18, leftS: 200, afloat: 3 });
  }
  return t;
}

/** 1 歩: その任務の欄を動かす */
function step(m: string, t: BoatTelemetry, w: ReturnType<typeof walker>): void {
  const o = t as unknown as Any;
  const { set, num, inc } = w;
  set(o, 'shallowState', [0, 0, 0, 0, 1, 1, 2, 3]);
  num(o, 'shallowAheadM', 20, 400);
  set(o, 'targetStep', ['stop', 'silent', 'cruise', 'full']);
  set(o, 'callFlags', [0, 0, 0, 1, 2, 4, 8]);
  set(o, 'playerDetected', [false, true]);
  num(o, 'homeEdgeM', 100, 4000);
  num(o, 'detectRangeM', 200, 3000);
  num(o, 'rudder', -1, 1);
  set(o, 'homeWaiting', [false, false, false, false, false, false, false, true], 0.05);
  set(o, 'fuelEmpty', [false, false, false, false, false, false, false, true], 0.05);
  for (const k of ['torpedoUnder', 'smokeBarrage', 'torpedoesShotDown']) inc(o, k, 0.02);
  if (m === 'us_02' && inc(o, 'transportGunSeq', 0.03)) o['transportGunKind'] = 1 + ((o['transportGunSeq'] as number) % 3);
  const d = o['dawn'] as Any;
  set(d, 'threat', m === 'us_02' ? [0] : [0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5], 0.1);
  set(d, 'reached', [false, false, false, true], 0.05);
  set(d, 'plane', [0, 1, 2, 3]);
  set(d, 'bombsLeft', [0, 2, 8]);
  num(d, 'inboundDistM', 400, 4000);
  num(d, 'restS', 1, 20);
  set(d, 'fallingArc', [false, true]);
  set(d, 'toEscort', m === 'us_01' ? [false, true] : [false]);
  set(o, 'enemySighted', [false, true]);
  if (m === 'us_01') { set(o, 'escortHp', [90, 71, 50, 22]); set(o, 'escortSunk', [false, false, false, true], 0.03); num(o, 'escortDistM', 50, 900, 0.1); }
  if (m === 'us_01' || m === 'us_02') { set(o, 'friendlyPhase', [0, 0, 1, 2, 3]); set(o, 'friendlyPending', [false, true]); num(o, 'friendlyLeftS', 0.2, 5); set(o, 'friendlyPasses', [0, 1, 2]); set(o, 'friendlyOutcome', [0, 1, 2, 3]); }
  if (m === 'us_01' || m === 'us_02' || m === 'us_04' || m === 'us_06') {
    set(o, 'planePhase', [0, 0, 1, 2, 3, 4, 5, 6]); set(o, 'planeLocked', [false, true]); num(o, 'planeDx', -2000, 2000); num(o, 'planeDy', -2000, 2000); set(o, 'planeWake', [false, true]); set(o, 'planeFlareOn', [false, true]);
    set(o, 'planeBombAir', [false, true]); set(o, 'planeBombsDropped', [0, 1, 2]); set(o, 'planeBombsHit', [0, 1]); set(o, 'planeOutcome', [0, 1, 2, 3]); num(o, 'planeDistM', 100, 2500);
  }
  if (m === 'us_02') { set(o, 'stormState', [0, 1, 2, 3]); num(o, 'stormGapM', 50, 1500); set(o, 'stormFast', [false, true]); set(o, 'stormNorth', [false, true]); }
  if (m === 'us_03') {
    set(o, 'gunStatus', [0, 1, 2, 3, 4, 5]); set(o, 'gunFast', [false, true]); num(o, 'gunTargetM', 60, 900); num(o, 'gunReloadLeftS', 0, 3.2); num(o, 'bargeEscapeS', 1, 30); set(o, 'batteryInArc', [false, false, true]); set(o, 'batteryAlerted', [false, true]);
    if ((o['bargesSunk'] as number) + (o['bargesBeached'] as number) < 5) { inc(o, 'bargesSunk', 0.03); inc(o, 'bargesBeached', 0.02); } else { o['bargesSunk'] = 0; o['bargesBeached'] = 0; }
  }
  if (m === 'us_04' || m === 'us_05') { const s = o['strait'] as Any; set(s, 'bowOnMask', [0, 0, 1, 2]); num(s, 'bowOnM', 100, 1200); if (m === 'us_05') set(s, 'bowOnNounJa', ['戦艦', '重巡', '駆逐艦']); }
  if ((o['radar'] as Any)['enabled']) { const q = o['radar'] as Any; if (w.on(0.02)) q['firstS'] = 20; set(q, 'contacts', [0, 1, 2, 5]); inc(q, 'newCount', 0.02); inc(q, 'lostCount', 0.02); num(q, 'newX', 0, 6000); num(q, 'lostX', 0, 6000); num(q, 'newY', 0, 6000); }
  if (m === 'us_05') {
    const q = o['recon'] as Any; set(q, 'stage', [0, 1, 2, 3, 4], 0.03); set(q, 'radioBroken', [false, true]); num(q, 'trackLeftS', 0, 20);
    set(q, 'events', [1, 2, 4, 8, 16, 32]); inc(q, 'eventCount', 0.03); inc(q, 'seenCount', 0.02); if (inc(q, 'capHits', 0.02)) q['capHitN'] = 1 + ((q['capHits'] as number) % 4);
    if (w.on(0.02)) { q['seenAtS'] = 10; q['sentAtS'] = 30; q['pendingAtS'] = 20; q['radioBrokenAtS'] = 18; q['relayedAtS'] = 40; }
  }
  if (m === 'us_06') { const a = o['anchor'] as { stage: number[]; reason: number[] } & Any; if (w.on(0.05)) { a.stage[0] = Math.min(3, a.stage[0]! + 1); a.reason[0] = 1 + Math.floor(Math.abs(o['rudder'] as number) * 5); } inc(a, 'noticedCount', 0.02); inc(a, 'underwayCount', 0.02); set(a, 'backdropOn', [false, true]); num(a, 'backdropS', 0, 40); }
  if (m === 'us_07') {
    const q = o['rescue'] as Any; set(q, 'aboard', [0, 3, 12, 20]); set(q, 'delivered', [0, 12, 41]); q['objectiveReached'] = (q['delivered'] as number) >= 40; set(q, 'timeUp', [false, false, false, true], 0.04); set(q, 'picking', [false, true]); set(q, 'transferring', [false, true]);
    num(q, 'nearDx', -300, 300); num(q, 'nearDy', -300, 300); set(q, 'nearCount', [0, 3, 7]); num(q, 'fitchDx', -120, 1200); num(q, 'fitchDy', -120, 1200); set(q, 'pickRun', [1, 4]); set(q, 'transferRun', [2, 9]);
    for (const k of ['pickSeq', 'transferSeq', 'shellSeq', 'mineSeenSeq', 'mineBlowSeq', 'sboatRetreatSeq', 'seaShellSeq', 'wave2Seq', 'friendlySeq']) inc(q, k, 0.01);
    set(o, 'batteryInArc', [false, true]); set(o, 'batteryAlerted', [false, true]);
  }
  if (t.pt.enabled) {
    const p = t.pt as unknown as Any; set(p, 'alive', [0, 1, 2]); set(p, 'detected', [false, true]); set(p, 'passing', [false, false, true]); set(p, 'dodge', [0, 1, 2, 3]); num(p, 'escapeDeg', 0, 359); num(p, 'dx', -1500, 1500); num(p, 'dy', -1500, 1500);
    set(p, 'fired', [false, true]); set(p, 'sighted', [false, true]); set(p, 'threatPhase', [-1, 0, 1, 2, 3, 4]); inc(p, 'passSeq', 0.02); set(p, 'lastPassHits', [0, 1, 4]); set(p, 'lastPassFired', [false, true]); set(p, 'leftAtDawn', [false, true]); set(p, 'burst', [false, true]); set(p, 'burstFired', [false, true]);
    set(p, 'gunStatus', [0, 0, 1, 2, 3, 4, 5]); num(p, 'gunTargetM', 50, 900); set(p, 'gunFast', [false, true]); set(p, 'gunHits', [0, 7, 31]); num(p, 'reloadLeftS', 0, 3); set(p, 'gunEvent', [0, 1, 2, 3]); inc(p, 'gunEventSeq', 0.02); set(p, 'targetKind', m === 'jp_01' ? [0, 1, 2] : m === 'jp_04' ? [0, 3] : [0]); set(p, 'fighting', [0, 1, 2]); set(p, 'sunk', [0, 1]);
  }
  if (m === 'jp_01') { const c = t.convoy as unknown as Any; num(c, 'leftM', 0, 2000); inc(c, 'arrived', 0.005); inc(c, 'sunk', 0.005); if ((c['arrived'] as number) + (c['sunk'] as number) > 3) { c['arrived'] = 0; c['sunk'] = 0; } c['afloat'] = 3 - (c['arrived'] as number) - (c['sunk'] as number); c['resolved'] = c['afloat'] === 0; }
  if (m === 'jp_05') { const e = t.engine as unknown as Any; set(e, 'stage', [0, 1, 2, 3], 0.05); num(e, 'heat', 0, 1); num(e, 'limpLeftS', 0, 20); if (inc(e, 'eventSeq', 0.02)) e['lastEvent'] = 1 + ((e['eventSeq'] as number) % 3); }
  if (m === 'jp_02') { const p = t.patrol as unknown as Any; set(p, 'phase', [0, 1, 2, 3, 4]); set(p, 'threat', [0, 0, 1, 2, 3, 4, 5]); set(p, 'resultKind', [0, 0, 1, 2, 3, 4]); num(p, 'bearingDeg', 0, 359); num(p, 'distM', 100, 4000); num(p, 'countdownS', 0, 20); num(p, 'orbitLeftS', 0, 20); num(p, 'nextPassS', 0, 60); num(p, 'wakeLeftS', 0, 10); set(p, 'bombsLeft', [0, 1, 2]); set(p, 'radar', [false, true]); set(p, 'viaWake', [false, true]); set(p, 'seen', [false, true]); set(p, 'sortieBombs', [0, 2]); set(p, 'sortieHits', [0, 1]); set(p, 'sortieDamage', [0, 20]); set(p, 'fallingArc', [false, true]); }
  if (m === 'jp_04') {
    const l = t.landing as unknown as Any; num(l, 'leftS', 1, 100); num(l, 'pct', 0, 99); l['pct'] = Math.floor(l['pct'] as number); set(l, 'hits', [0, 1]); set(l, 'resolved', [false, false, false, true], 0.03); set(l, 'phase', [0, 0, 0, 1, 2], 0.03); set(l, 'reportSub', [0, 1, 2, 3]); set(l, 'reportI', [-1, 0, 1]); set(l, 'reportStep', [3, 9, 22]); set(l, 'reportDirIdx', [0, 2, 5]); num(l, 'wakes', 0, 4); l['wakes'] = Math.floor(l['wakes'] as number); num(l, 'wakeCpaS', 0, 20);
    set(l, 'fireLineI', [-1, -1, 0]); set(l, 'fireLineStep', [2, 5]); set(l, 'fireLineDirIdx', [1, 6]);
    if (inc(l, 'eventSeq', 0.03)) { l['eventKind'] = 1 + ((l['eventSeq'] as number) % 7); l['eventBoat'] = 0; l['eventM'] = 450; l['eventCount'] = 2; l['eventBoats'] = 1; l['eventHits'] = 1; l['eventPct'] = 40; }
    const a = t.ally as unknown as Any; set(a, 'ringCall', [false, true]); set(a, 'runHint', [false, true]); set(a, 'gunEvent', [false, true]); set(a, 'litShown', [false, true]);
  }
  if (m === 'jp_03') {
    const e = t.evac as unknown as Any; set(e, 'control', [0, 1, 4]); set(e, 'phase', [0, 1, 2, 3, 4, 5]); set(e, 'latch', [0, 1, 2]); set(e, 'hint', [0, 1, 2, 3, 4, 5, 6]); set(e, 'hintShelter', [0, 1, 3]); set(e, 'hintFree', [0, 1, 3]); set(e, 'hauling', [false, true]); num(e, 'haulPct', -1, 99); e['haulPct'] = Math.floor(e['haulPct'] as number); set(e, 'shelter', [-1, 0, 3]);
    set(e, 'near', [-1, 0, 1, 3]); set(e, 'nearFree', [1, 3]); num(e, 'nearEdgeM', 20, 1800); num(e, 'nearDx', -900, 900); num(e, 'nearDy', -900, 900); num(e, 'nextWaveS', 0, 40); num(e, 'leftS', 0, 240); set(e, 'coverHold', [0, 0, 3]); set(e, 'settled', [false, false, false, true], 0.02); set(e, 'falling', [false, true]); set(e, 'fireGroup', [-1, -1, 2]);
    set(e, 'annKind', [0, 1, 2, 3]); set(e, 'annWave', [0, 1, 3]); set(e, 'annPlanes', [2, 4]); set(e, 'annFlights', [2, 3]); set(e, 'annCount', [0, 1, 2]); set(e, 'annNoTarget', [0, 1]); set(e, 'annLost', [0, 1]); (e['annTargets'] as Int32Array)[1] = 3; (e['annTargetPlanes'] as Int32Array).fill(2); inc(e, 'annSeq', 0.02);
    if (inc(e, 'eventSeq', 0.03)) { e['event'] = 1 + ((e['eventSeq'] as number) % 12); e['eventGroup'] = 2; e['eventN'] = 1; e['eventShelter'] = 1; }
    set(e, 'survivors', [18, 11, 5]); set(e, 'takeHold', [false, true]);
  }
}

/** その言語の束（同じ文は 1 回）。組み立てが落ちる組み合わせ（あり得ない値）は飛ばし、数を返す */
export async function missionCorpus(lang: Lang, steps: number): Promise<{ lines: CorpusLine[]; skipped: number; modes: Set<number> }> {
  const { MissionLine } = (await import('../src/ui/mission-line' as string)) as { MissionLine: new (s: null, b: Buf) => Line };
  const { LineBuffer } = (await import('../src/ui/line-buffer' as string)) as { LineBuffer: new () => Buf };
  const { dangerNow } = (await import('../src/ui/mission-desk' as string)) as { dangerNow: (mode: number, t: BoatTelemetry, text: string) => boolean };
  setLang(lang);
  const seen = new Set<string>();
  const lines: CorpusLine[] = [];
  const modes = new Set<number>();
  let skipped = 0;
  for (const m of MISSIONS) {
    const r = new SeededRng(1000 + MISSIONS.indexOf(m));
    const w = walker(r);
    for (let run = 0; run < 6; run++) {
      const t = base(m);
      const buf = new LineBuffer();
      let line = new MissionLine(null, buf);
      let now = 0;
      for (let i = 0; i < steps; i++) {
        step(m, t, w);
        now += 200;
        try {
          line.refresh(t, now);
        } catch {
          skipped++;
          line = new MissionLine(null, buf);
          continue;
        }
        if (buf.text === '') continue;
        const danger = dangerNow(line.mode, t, buf.text);
        modes.add(line.mode);
        const key = `${line.mode}|${danger ? 1 : 0}|${buf.text}`;
        if (seen.has(key)) continue;
        seen.add(key);
        lines.push({ mission: m, mode: line.mode, color: buf.color, danger, text: buf.text });
      }
    }
  }
  setLang('ja');
  return { lines, skipped, modes };
}
