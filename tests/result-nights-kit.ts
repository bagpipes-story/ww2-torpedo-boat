// Result の画面の試験の材料（v0.13.6）: 本当のビルドで 13 任務を遊んで写した MissionResult（帰投・喪失の 26 夜。tests/fixtures/result-nights.json。NaN・∞・型つき配列は { $ } で書いてある）と、
// どの行も出て幅も数も一番大きい夜（busiest）・見出しの印（ハード・史実・カスタム）を付けた夜。文はすべてゲームの関数が組む。
import { readFileSync } from 'node:fs';
import { gameData } from '../src/config/game-data';
import { tallyEntriesEn, tallyEntriesJa } from '../src/core/kpi-record';
import { KPI_EN } from '../src/i18n/en/result';
import type { ScoreBreakdown, ScoringParams } from '../src/core/scoring';
import type { MissionResult } from '../src/ui/mission-result';
import { resultTailRowsJa } from '../src/ui/result-lines';
import { resultTailRowsEn } from '../src/ui/result-lines-en';

/** 得点の後の節の行の文だけ（v0.13.5 までの resultTailLinesJa/En と同じ並び） */
export const resultTailLinesJa = (r: MissionResult, score: ScoreBreakdown, sp: ScoringParams): string[] => resultTailRowsJa(r, score, sp).map((l) => l.text);
export const resultTailLinesEn = (r: MissionResult, score: ScoreBreakdown, sp: ScoringParams): string[] => resultTailRowsEn(r, score, sp).map((l) => l.text);

// 作り物の夜は鍵を自由に書き換える（型は材料の側で決まっている）
type Night = MissionResult & Record<string, any>;
const RAW = JSON.parse(readFileSync(new URL('./fixtures/result-nights.json', import.meta.url), 'utf8')) as Record<string, Record<'ret' | 'lost', unknown>>;
const SPECIAL: Readonly<Record<string, number | undefined>> = { NaN: NaN, Inf: Infinity, '-Inf': -Infinity, undef: undefined };

function decode(x: any): any {
  if (x === null || typeof x !== 'object') return x;
  if (Array.isArray(x)) return x.map(decode);
  if (typeof x.$ === 'string') {
    if (x.$ in SPECIAL) return SPECIAL[x.$];
    if (x.$ === 'ta') return new (globalThis as any)[x.t](x.v.map(decode));
  }
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, decode(v)]));
}

export const NIGHT_IDS = Object.keys(RAW);
export const NIGHT_MODES = ['ret', 'lost'] as const;
export type NightMode = (typeof NIGHT_MODES)[number];

/** 写した夜（毎回新しい写し＝書き換えてよい） */
export function night(id: string, mode: NightMode): Night {
  return decode(RAW[id]![mode]) as Night;
}

/** 見出しの印を付ける（ハード × 史実 × カスタム） */
export function marked(r: Night, hard: boolean, historical: boolean, custom: boolean): Night {
  Object.assign(r.sortie, { hard, historical });
  if (custom) r.sortie = { ...r.sortie, custom: { items: ['torpedo_mk13'] } } as never;
  return r;
}

const BANDS = ['<=400yd', '400-800yd', '800-1200yd', '1200-2000yd', '>=2000yd'];
const bandsOf = (v: readonly (readonly [number, number, number])[]): Night['bands'] => BANDS.map((band, i) => ({ band, shots: v[i]![0], hits: v[i]![1], duds: v[i]![2] })) as Night['bands'];
/** 通算の記録の行（systems/kpi-storage と同じ文） */
export function kpiOf(en: boolean, shots: number[], hits: number[], add: number): NonNullable<Night['kpi']> {
  const t = { shots, hits } as never;
  const total = shots.reduce((a, b) => a + b, 0);
  const byRange = gameData.hitRateModel.kpi_by_range;
  return {
    byBand: en ? tallyEntriesEn(t, byRange) : tallyEntriesJa(t, byRange),
    legend: en ? KPI_EN.legend(3, total, add, 20, true) : `通算 = 正しく狙った 1 本（ずれ ±3° 以内）の累計 ・ 計 ${total} 本（今回 +${add}）・ 各帯 20 本で判定`,
  } as NonNullable<Night['kpi']>;
}

/** 行の数も幅も一番大きい夜（帰投せず・死傷・暴風〔us_01・us_02〕・味方機・水上機・兵装・6 本の魚雷・空襲・追撃・開店の支度金とご褒美） */
export function busiest(id: string, mode: NightMode, en: boolean): Night {
  const r = night(id, mode);
  const torp = r.bands.some((b) => b.shots > 0) || r.kpi !== null;
  Object.assign(r, { returned: false, reason: 'adrift', ringDistM: 12340, elapsedS: 1234, hpLeft: 12, crewAlive: Math.max(1, Math.floor(r.crewTotal / 2) - 1), crewTurnFactor: 0.76, crewAccelFactor: 0.8, extinguishHoldS: 2.1, fuelLeftPct: 0, detections: 12 });
  r.sortie.hard = true;
  if (r.shipsTotal > 0) Object.assign(r, { shipsTotal: Math.max(2, r.shipsTotal), shipsSunk: 1 });
  r.arms = { shipRounds: 1212, shipHits: 296, aaRounds: 1340, downs: 2, downsSeaplane: 1, downsSortie: 0, blindTorpedoes: torp ? 0 : 2, blindKind: r.pt ? 'pt' : 'barge', ...(r.transportEnabled ? { transportGunHits: 38 } : {}) } as never;
  if (torp) {
    Object.assign(r, { shots: Array.from({ length: 6 }, () => ({})), capacity: 6, hits: 3, duds: 1, misses: 3, fuelAtFirstLaunchPct: 74, bands: bandsOf([[1, 1, 1], [2, 1, 0], [1, 1, 0], [1, 0, 0], [1, 0, 0]]) });
    if (r.kpi) r.kpi = kpiOf(en, [113, 141, 164, 138, 126], [89, 72, 65, 21, 14], 4);
  }
  if (r.friendlyEnabled) Object.assign(r, { friendlyPhase: 4, friendlyOutcome: 1, friendlyPasses: 2, friendlyReactS: 11.6, friendlyPeriodS: 6 });
  if (r.seaplaneEnabled) {
    Object.assign(r, { seaplaneOutcome: 2, seaplaneSorties: 2, seaplaneLost: 2, seaplaneSlowReactS: 12.3, seaplaneFlareLitS: 118.4, seaplaneShellsUnderFlare: 114, seaplaneBombs: 6, seaplaneBombHits: 1, seaplaneDodgeS: [0.6, NaN, 1.2, 0.9, 2.2, NaN] });
    Object.assign(r, id === 'us_06' ? { seaplaneAttacks: 3, seaplaneAttacked: true } : { seaplaneBombs: 2 });
  }
  if (id === 'us_01' || id === 'us_02') Object.assign(r, { stormEnabled: true, stormSafeKt: 18, stormInsideS: 126.4, stormOverS: 39.8, stormMeanKt: 21, stormSlams: 17, stormSlamDamage: 63 });
  Object.assign(r.dawn, { reached: true, caughtOutside: true, daylightS: 174 });
  const strike = r.dawn.strike as Record<string, unknown> | null | undefined;
  if (strike) Object.assign(strike, { waves: 3, bombs: 12, hitsPlayer: 2, dodgeS: [0.6, 1.1, NaN, 0.9, 1.4, 0.7, NaN, 2.1], ...(strike['vip'] ? { bombsAtEscort: 5, hitsEscort: 1 } : {}) });
  if (r.shipsTotal > 0 && r.dawn.air === 1) Object.assign(r.dawn, { shipsWithdrawn: 1 });
  if (r.escort) Object.assign(r.escort, { hpLeft: 21, hits: 12, damage: 69, maxDistM: 1163 });
  if (r.pt) Object.assign(r.pt, { leftAtDawn: false, passes: 13, maxPasses: 15, firedPasses: 12, cleanPasses: 7, shots: 484, hits: 14, firstDetectM: 780, firstDetectBand: 'cruise', lostContacts: 12, closestM: 210, minWarnS: 1.4, gunShots: 1168, gunHits: 112, retired: 1, sunk: 1, bursts: 13, suppressions: 4, alive: 1 });
  const landing = r.landing as Record<string, any> | undefined;
  if (landing) {
    Object.assign(landing, { phase: 0, pct: 0.62, hits: 2, duds: 1, endKind: 3, dirJa: ['北', '東', '北東'], outcome: [9, 2, 3], launchM: [860, 1240, 1510], salvoHits: [1, 1, 0], salvoDuds: [1, 0, 0], salvoLeft: [0, 0, 1], fired: 12, hurriedFired: 6, engagedFired: 3 });
    if (landing['ally']) Object.assign(landing['ally'], { lit: 3, litSalvo: 2, shells: 146, chase: 15, hits: 14, retired: 1, sunk: 1, suppressions: 11, byAlly: [true, false, false] });
  }
  if (r.hunt) Object.assign(r.hunt, { sunk: 2, beached: 2, shots: 1212, hits: 312, firstShotM: 410, firstShotBand: 'cruise', firstDetectM: 520, killMinM: 180, killMaxM: 460, mgHits: 22, mgDamage: 44, batteryEnabled: true, batteryInArcS: 48, batteryShots: 12, batteryHits: 1, batteryDamage: 30 });
  if (r.convoy) {
    Object.assign(r.convoy, { arrived: 1, sunk: 1, hitsTaken: 39 });
    r.gunboat = { labelJa: '隼艇', hp: 31, maxHp: 80, hitsTaken: 12, sunk: false, sunkS: NaN, shots: 468, hits: 42, retired: 1, ptSunk: 1, suppressions: 3, attacked: 6 } as never;
  }
  if (r.engine) Object.assign(r.engine, { warns: 3, finals: 2, limps: 2, limpS: 42 });
  if (r.patrol) Object.assign(r.patrol, { passes: 12, passesWake: 5, hides: 6, finds: 4, findsVisual: 2, bombs: 6, hits: 1, damage: 18, dodgeS: [0.6, 1.2, NaN, 0.9, 1.4, 2.0] });
  if (r.evac) Object.assign(r.evac, { survivors: 7, cave: 4, cover: 2, outside: 1, byGroup: [1, 2, 2, 0, 1, 1], settleSurvivors: 8, lost: 13, aimed: 21, again: 14, downed: 2, chaseDowned: 1, came: 18, bombs: 131, boatHits: 24, switches: 26, promotions: 13 });
  if (r.rescue) Object.assign(r.rescue, { delivered: 26, deliveredAtReturn: 0, lostShell: 6, byOthers: 11, onWater: 5, aboard: 12, lostSunk: 0, friendlyBoats: 2, friendlyPicked: 11, minesSeen: 61, minesPlaced: 110, batteryShots: 124, batteryHits: 11, batterySeaShots: 119, sboats: 6, sboatWave2: 3, sboatRetreated: 2 });
  if (r.radar) Object.assign(r.radar, { unseenShots: 6, unseenHits: 2 });
  if (r.strait) Object.assign(r.strait, { inCount: 4, outCount: 2, sunk: 1, away: 1, inbound: 1 });
  if (r.anchor) Object.assign(r.anchor, { sunk: true, underwayS: 118, heldShots: 4, heldHits: 2, backdropS: 148 });
  if (r.recon) Object.assign(r.recon, { stage: 3, seenAtS: 148, relayedAtS: 210, sentAtS: 170, bbHits: 3, caHits: 1, ddHits: 1, bbSunk: 1, caSunk: 0, ddSunk: 1, detonations: 1, gone: 5 });
  r.store = { credited: 12345, granted: 3000, total: 1234567, saved: false, rewards: ['crew_veteran'] } as never;
  return r;
}
