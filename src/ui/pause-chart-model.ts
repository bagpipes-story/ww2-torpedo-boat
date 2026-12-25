// 一時停止の海図の中身（v0.13.12。純粋・開いた時に 1 回だけ）: 出撃準備の海図（ui/briefing-chart-model）の自分の側の物に、自艇の今の位置・HUD が出している「見つかる距離」の輪・今見えている物（端の印と同じ）を重ねる。
// 描かない物: 機雷・沿岸砲・暴風の帯・敵の出発点と来る方角（始まりの話なので、途中では古い）・見えていない艦。動いて場所の古くなる味方（卯月・ほかの隊）も描かない。フィッチは今の位置。
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { WorldSetup } from '../systems/world-setup-types';
import { chartModel, type ChartModel, type ChartNames } from './briefing-chart-model';

/** 今見えている物（HUD の端の印が指す物と同じ） */
export interface PauseContact {
  readonly kind: 'enemy' | 'plane' | 'friend' | 'survivor';
  readonly x: number;
  readonly y: number;
}
export interface PauseChart {
  readonly model: ChartModel;
  readonly contacts: readonly PauseContact[];
}

export function pauseChart(s: WorldSetup, t: BoatTelemetry, names: ChartNames): PauseChart {
  const m = chartModel(s, [], '', names);
  const own = { x: m.home.x - t.homeDx, y: m.home.y - t.homeDy };
  const r = t.rescue;
  const marks = m.marks
    .filter((k) => k.kind !== 'squad' && !(k.kind === 'ally' && !r))
    .map((k) => (k.kind === 'ally' && r ? { ...k, x: own.x + r.fitchDx, y: own.y + r.fitchDy } : k));
  const contacts: PauseContact[] = [];
  const add = (kind: PauseContact['kind'], dx: number, dy: number, on: boolean): void => {
    if (on && !Number.isNaN(dx) && !Number.isNaN(dy)) contacts.push({ kind, x: own.x + dx, y: own.y + dy });
  };
  // 条件は ui/hud-markers・ui/rescue-markers の印と同じ（見えている敵だけ）
  if (r) add('survivor', r.nearDx, r.nearDy, r.nearCount > 0);
  add('friend', t.convoy.nearestDx, t.convoy.nearestDy, t.convoy.enabled);
  add('friend', t.gunboat.dx, t.gunboat.dy, t.gunboat.enabled && !t.gunboat.sunk && !t.gunboat.resolved);
  add('enemy', t.enemyDx, t.enemyDy, t.enemySighted);
  add('plane', t.planeDx, t.planeDy, true);
  return { model: { ...m, marks, start: { ...own, deg: t.headingDeg }, rings: t.detectRangeM > 0 ? [{ r: t.detectRangeM, kind: 'cruise' }] : [], enemies: [] }, contacts };
}
