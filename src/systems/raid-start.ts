// 殴り込みモード（v0.10.1 S1a）の出撃の値（scenes/raid-scene の init が受ける。S1a は ?debug&raid=<面> の直行＝config/debug-raid。S1b の編成の画面もこの形で渡す）と、data の範囲へ収める読み。
// v0.10.1 S1b: reseed（「もう一度」「次の面へ」で seed を替えるか。編成の画面からの出撃は新しい夜・?debug&raid の直行は今のまま同じ夜）。
// v0.10.3: gear（殴り込みで効く艇の装備の id。編成の画面の「装備: カスタム」の時だけ・デフォルトは []）と upgrades（持っている味方の補強の id。S2・いつも効く）。
//   data に照らして効く物だけにするのは scenes/raid-scene（config/raid-loadout）。「もう一度」「次の面へ」は同じ物を引き継ぐ。
// v0.13.1 S1（ユーザーの要望「4隻を1隻ずつスロットで管理するように」）: docks（選んだドックの番号＝1 から・昇順。編成の画面のドックの入り切り）。
//   無ければ駆逐艦の数 n から 1〜n（?debug&raid の直行・前の版の値）。destroyers はいつも docks の数。
// Phaser 非依存・window を読まない（tests が node で読む）。
import { RAID_DOCTRINE_IDS, type RaidRules } from '../core/raid-data';
import { RAID_TIER_AV } from '../core/raid-refit';

export interface RaidStart {
  /** 面（1 以上の整数。6 面からは伸び） */
  readonly stage: number;
  readonly squads: number;
  readonly destroyers: number;
  /** 全体方針の語（data の doctrines.enabled の語） */
  readonly doctrine: string;
  readonly seed: number;
  /** 「もう一度」「次の面へ」で seed を替える（編成の画面からの出撃）。false は同じ夜（?debug&raid の直行） */
  readonly reseed: boolean;
  /** 艇の装備の id（v0.10.3。デフォルトの出撃は []） */
  readonly gear: readonly string[];
  /** 味方の補強の id（v0.10.3 S2。持っていなければ []） */
  readonly upgrades: readonly string[];
  /** 選んだドックの番号（v0.13.1 S1。1 から・昇順。raidStartChecked の後はいつもある） */
  readonly docks?: readonly number[];
  /** v0.13.1 S2: ドックごとの段（番号 − 1 で引く。core/raid-refit の RAID_TIER_*。無ければみな駆逐艦）と、それを艦の順に並べた段（raidStartChecked の後はいつもある） */
  readonly dockTiers?: readonly number[];
  readonly tiers?: readonly number[];
}

const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isNumList = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === 'number');

export function isRaidStart(v: unknown): v is RaidStart {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r['stage'] === 'number' && typeof r['squads'] === 'number' && typeof r['destroyers'] === 'number' && typeof r['doctrine'] === 'string' && typeof r['seed'] === 'number' &&
    typeof r['reseed'] === 'boolean' && isStrList(r['gear']) && isStrList(r['upgrades']) && (r['docks'] === undefined || isNumList(r['docks'])) &&
    (r['dockTiers'] === undefined || isNumList(r['dockTiers']))
  );
}

/**
 * data の範囲へ収める: 面は 1 以上の整数（読めなければ 1）・隊は 1〜squads_max・駆逐艦は 0〜destroyers_max（NaN は全戦力）・方針は data の語（無い語・null は自動）・seed は 0 以上の整数（読めなければ 1）。
 * gear・upgrades は重なりを落とすだけ（効く物だけにするのは data を読む scenes/raid-scene）。
 * docks（v0.13.1 S1）は 1〜destroyers_max の整数だけを重ならず昇順に（destroyers はその数）。無ければ 1〜destroyers
 */
export function raidStartChecked(
  rules: RaidRules, stage: number, squads: number, destroyers: number, doctrine: string | null, seed: number, reseed: boolean, gear: readonly string[] = [], upgrades: readonly string[] = [],
  docks?: readonly number[],
  dockTiers?: readonly number[],
): RaidStart {
  const pl = rules.player;
  const al = rules.allies;
  const clampInt = (v: number, lo: number, hi: number): number => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : hi);
  const ds = docks !== undefined
    ? [...new Set(docks.filter((k) => Number.isInteger(k) && k >= 1 && k <= al.destroyersMax))].sort((a, b) => a - b)
    : Array.from({ length: clampInt(destroyers, 0, al.destroyersMax) }, (_, i) => i + 1);
  return {
    stage: Number.isInteger(stage) && stage >= 1 ? stage : 1,
    squads: clampInt(squads, 1, pl.squadsMax),
    destroyers: ds.length,
    doctrine: doctrine !== null && (RAID_DOCTRINE_IDS as readonly string[]).includes(doctrine) && rules.doctrines.enabled.includes(doctrine as (typeof RAID_DOCTRINE_IDS)[number]) ? doctrine : 'auto',
    seed: Number.isInteger(seed) && seed >= 0 ? seed >>> 0 : 1,
    reseed,
    gear: [...new Set(gear)],
    upgrades: [...new Set(upgrades)],
    docks: ds,
    // v0.13.1 S2: 段は 0〜4 の整数だけ（ほかは駆逐艦）。艦の順は docks の順。dockTiers はもう一度・次の面へ持ち越す
    ...(dockTiers !== undefined ? { dockTiers: [...dockTiers] } : {}),
    tiers: ds.map((n) => {
      const t = dockTiers?.[n - 1] ?? 0;
      return Number.isInteger(t) && t >= 0 && t <= RAID_TIER_AV ? t : 0;
    }),
  };
}
