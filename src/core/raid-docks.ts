// 殴り込みの友軍艦のドック（v0.13.1 S1。ユーザーの要望 2026-12-17「現在駆逐艦は一つのボタンで4隻まで増やすように管理してるけど、4隻を1隻ずつスロットで管理するようにしてください。
// スロットの見た目はドック風にしてください。また、１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください。友軍艦をストアで育てていく体験をユーザーに持たせられるようにしたいです。」）
// の純粋な規則: 第 N ドックはストアの駆逐艦 N 番艦（data/store.json の allies の kind destroyer の N 番目。前の品の鎖＝第 1 ドックから順に）を交換すると配備される。
// S1 の艦はみな駆逐艦（改装の段＝軽巡・重巡・戦艦か水上機母艦は S2・S3 で足す）。保存は今までどおり持ち物の id（新しい鍵は無い＝前の版の持ち物がそのままドックになる）。
// Phaser 非依存・乱数なし（tests/raid-docks）。
import type { RaidAlly } from './raid-allies';

/** ドックの艦の級（S1 は駆逐艦だけ。S2 で軽巡・重巡、S3 で戦艦か水上機母艦を足す） */
export type RaidDockClass = 'dd';

export interface RaidDock {
  /** ドックの番号（1 から） */
  readonly n: number;
  /** 配備する品（駆逐艦 n 番艦） */
  readonly item: RaidAlly;
  readonly deployed: boolean;
  /** 今の艦の級（配備していなければ null） */
  readonly ship: RaidDockClass | null;
}

/** ドックの並び（駆逐艦の品の表の順＝第 1〜第 n ドック）。確保は呼ぶ時だけ（ストアの画面の create） */
export function raidDocksOfStore(owned: readonly string[], allies: readonly RaidAlly[]): RaidDock[] {
  return allies
    .filter((a) => a.kind === 'destroyer')
    .map((item, i) => {
      const deployed = owned.includes(item.id);
      return { n: i + 1, item, deployed, ship: deployed ? 'dd' : null };
    });
}

/** 品の id が第何ドックの品か（駆逐艦の品でなければ 0） */
export function raidDockOfItem(id: string, allies: readonly RaidAlly[]): number {
  let n = 0;
  for (const a of allies) {
    if (a.kind !== 'destroyer') continue;
    n++;
    if (a.id === id) return n;
  }
  return 0;
}
