// 一時停止の画面の「今の状態」の升（v0.13.12。純粋・開いた時に 1 回だけ）: 任務は HUD の左上（時計・HP・乗員・燃料）と兵装（魚雷・命中）の数、殴り込みは夜明けまで・護衛・艇・残りの魚雷・友軍艦・命中。
// どれも HUD がもう出している数か、画面に見えている物の数だけ。色と帯の決めは HUD と同じ（HP の低い所・燃料の警告と帰投に要る分の青い目盛り）。Phaser・DOM を読まない（tests が node で読む）。
import { HP_LOW_RATIO } from '../config/hud-text-config';
import { PAUSE_CELL_JA, PAUSE_COLOR, PAUSE_UNIT_JA } from '../config/pause-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { CALL_FUEL } from '../core/mission-flow';
import type { RaidWorld } from '../core/raid-types';
import { raidSquadTorpedoes } from '../core/raid-units';
import { PAUSE_EN } from '../i18n/en/pause';
import { isEn, pick } from '../i18n/lang';
import { mssJa } from './evac-text';

export interface PauseBar {
  /** 残りの割合 0〜1 */
  readonly k: number;
  readonly color: number;
  /** 青い目盛り（全速で帰投地点まで戻るのに要る燃料の割合） */
  readonly need?: number;
}
export interface PauseCell {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly unit: string;
  readonly warn: boolean;
  readonly bar?: PauseBar;
}

/** 左上の時計（ui/dawn-lines の clockJa と同じ分かれ） */
function clockCell(t: BoatTelemetry): PauseCell {
  const w = pick(PAUSE_CELL_JA, PAUSE_EN.cell);
  const after = t.dawn.reached;
  const label = t.rescue ? (after ? w.rescueAfter : w.rescue) : t.dawn.dayStart ? (after ? w.raidAfter : w.raid) : after ? w.dawnAfter : w.dawn;
  return { id: 'clock', label, value: after ? `+${mssJa(Math.floor(t.dawn.daylightS))}` : mssJa(Math.max(0, t.timeLeftS)), unit: '', warn: after };
}

export function missionCells(t: BoatTelemetry): PauseCell[] {
  const w = pick(PAUSE_CELL_JA, PAUSE_EN.cell);
  const u = pick(PAUSE_UNIT_JA, PAUSE_EN.unit);
  const hpK = t.hpMax > 0 ? Math.max(0, Math.min(1, t.hp / t.hpMax)) : 0;
  const hurt = [...(t.onFire ? [w.fire] : []), ...(t.engineDamaged ? [w.engine] : [])];
  const fuelWarn = t.fuelEmpty || t.fuel01 < t.fuelNeed01 || (t.callFlags & CALL_FUEL) !== 0;
  const fuel: PauseBar = { k: Math.max(0, Math.min(1, t.fuel01)), color: fuelWarn ? PAUSE_COLOR.warn : PAUSE_COLOR.fuel, ...(t.atHome ? {} : { need: Math.max(0, Math.min(1, t.fuelNeed01)) }) };
  return [
    clockCell(t),
    // 火災と機関の損傷は題の所に（数と帯は HP）
    { id: 'hp', label: hurt.length > 0 ? hurt.join(isEn() ? ' · ' : '・') : t.evac.enabled ? w.leaderHp : w.hp, value: String(Math.ceil(t.hp)), unit: `/ ${Math.round(t.hpMax)}`, warn: hurt.length > 0 || hpK < HP_LOW_RATIO, bar: { k: hpK, color: hpK < HP_LOW_RATIO ? PAUSE_COLOR.warn : PAUSE_COLOR.ok } },
    { id: 'fuel', label: w.fuel, value: String(Math.max(0, Math.min(100, Math.ceil(t.fuel01 * 100)))), unit: '%', warn: fuelWarn, bar: fuel },
    { id: 'torpedoes', label: w.torpedoes, value: String(t.torpedoesLeft), unit: u.torpedo, warn: false },
    t.gunMission ? { id: 'kills', label: w.kills, value: String(t.bargesSunk), unit: u.ship, warn: false } : { id: 'hits', label: w.hits, value: String(t.hits), unit: u.torpedo, warn: false },
    { id: 'crew', label: w.crew, value: String(t.crewAlive), unit: `/ ${t.crewTotal}`, warn: t.crewAlive < t.crewTotal },
  ];
}

const outOf = (n: number, unit: string): string => (unit === '' ? `/ ${n}` : `/ ${n} ${unit}`);

export function raidCells(w: RaidWorld): PauseCell[] {
  const t = pick(PAUSE_CELL_JA, PAUSE_EN.cell);
  const u = pick(PAUSE_UNIT_JA, PAUSE_EN.unit);
  const left = Math.max(0, w.setup.stage.durationS - w.nowS);
  const escorts = w.ships.filter((s, i) => i > 0 && !s.sinking).length;
  const boats = w.boats.filter((b) => b.afloat).length;
  const allies = w.allies.filter((a) => a.afloat).length;
  const torps = w.squads.reduce((a, s) => a + raidSquadTorpedoes(s), 0);
  return [
    { id: 'clock', label: t.dawn, value: mssJa(left), unit: '', warn: left < 60 },
    { id: 'escorts', label: t.escorts, value: String(escorts), unit: outOf(w.ships.length - 1, u.ship), warn: false },
    { id: 'hits', label: t.hits, value: String(w.torpedoHits), unit: u.torpedo, warn: false },
    { id: 'boats', label: t.boats, value: String(boats), unit: outOf(w.boats.length, u.ship), warn: boats * 2 < w.boats.length },
    { id: 'torpedoes', label: t.squadTorpedoes, value: String(torps), unit: u.torpedo, warn: torps === 0 },
    ...(w.allies.length > 0 ? [{ id: 'allies', label: t.allies, value: String(allies), unit: outOf(w.allies.length, u.ship), warn: allies * 2 < w.allies.length }] : []),
  ];
}
