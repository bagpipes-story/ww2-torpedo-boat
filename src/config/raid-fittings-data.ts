// 殴り込みの追加装備（v0.13.9）の Boot の検査 V-G12: data/raid.json の allies.fittings（と v0.14.0 の player.rockets＝魚雷艇のロケット弾）は「買っていない夜」の値＝どの装備も効かない（0 か 1）。
// 買った段の値は data/store.json にあり、出撃の写しだけが替わる（config/raid-class-upgrades）。ここに効く値が残っていると、買っていない人の夜も較正の表も黙って替わる。
// 出撃の写しでは見ない（買えば替わるのが正しい）＝Boot と tests が base の data で 1 回（V-G8 の validateRaidAllyHits と同じ）。例外は鍵を名指す日本語。window を読まない。
// 形と範囲・星弾の duration_s ≤ gap_s は core/raid-fittings の raidFittingsFromData（V-G1。写しでも見る）。
import { getRaidRules } from './raid-data';
import type { GameData } from './game-data';

/** V-G12: 買っていない値の表（鍵・今の値・効かない値） */
export function validateRaidFittings(data: GameData): void {
  const rules = getRaidRules(data);
  const f = rules.allies.fittings;
  const rows: readonly (readonly [key: string, now: number, off: number])[] = [
    ['sonar_hear_m', f.sonarHearM, 0],
    ['warhead_factor', f.warheadFactor, 1],
    ['flashless_hit_length', f.flashlessHitLength, 1],
    ['star_shell.dispersion_factor', f.star.dispersionFactor, 1],
    ['pump_hull_per_min', f.pumpHullPerS, 0],
    ['aa_range_m', f.aaRangeM, 0],
    ['second_battery.mounts', f.batteryMounts, 0],
    ['power_keep', f.powerKeep, 0],
    ['flag_call_s', f.flagCallS, 0],
  ];
  const rk = rules.player.rockets;
  const all = [...rows.map(([k, now, off]) => [`allies.fittings.${k}`, now, off] as const), ['player.rockets.salvos', rk.salvos, 0] as const, ['player.rockets.suppress_s', rk.suppressS, 0] as const];
  for (const [key, now, off] of all) {
    if (now !== off) throw new Error(`raid.json V-G12: ${key} は ${off}（買っていない値。買った段の値は store.json の allies に置く。CLAUDE.md §2「殴り込みモード」）`);
  }
}
