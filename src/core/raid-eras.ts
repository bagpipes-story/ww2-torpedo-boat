// 殴り込みの装備の時代（v0.14.0。ユーザーの要望「魚雷6本は30面クリア後にアンロックする装備…30面＝時代にあったもの、50面＝近代化改修、70面＝レールガンなど未来」）の番号と開く面の規則:
// 基本（初めから）→ 大戦末期（30 面を勝てば）→ 近代化改修（50 面）→ 未来（70 面）。開く面の数は data/store.json の raid_eras（読み出しと検査 V-S11 は config/raid-era-data）。
// 面は「交換できるか」だけを決める＝1 度買った物は、届いた面に依らずいつも効く。「N 面を勝った」は保存の届いた面 reached が N＋1 以上（core/raid-progress。勝つと次の面が開く）。
// 補強の鎖は (艦級, 時代, 効きの形) ごと（core/raid-allies）＝後の時代の品が、同じ効きの基本の鎖を黙って置き換えない。Phaser 非依存・乱数なし。

/** 時代の id（並びが時代の順。data/store.json の raid_eras の id と、補強の品の era） */
export const RAID_ERA_IDS = ['base', 'war', 'modern', 'future'] as const;
export type RaidEraId = (typeof RAID_ERA_IDS)[number];

/** 1 つの時代（data/store.json の raid_eras） */
export interface RaidEra {
  readonly id: RaidEraId;
  /** この面を勝つと、その時代の品が交換できる（0 は初めから） */
  readonly unlockStage: number;
  readonly nameJa: string;
}

/** 勝った一番先の面（届いた面 reached の 1 つ前。壊れた値は 0＝どの時代も開かない） */
export function raidClearedStage(reached: number): number {
  return Number.isFinite(reached) ? Math.max(0, Math.floor(reached) - 1) : 0;
}

/** 開く面 unlockStage の品が、cleared 面まで勝った端末でまだ開いていないか */
export function raidStageLocked(unlockStage: number, cleared: number): boolean {
  return unlockStage > 0 && !(cleared >= unlockStage);
}
