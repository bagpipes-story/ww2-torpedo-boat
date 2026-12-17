// 殴り込みの友軍艦の段ごとの絵の鍵（v0.13.1 S2。ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」）。駆逐艦は今の味方の青いフレッチャー級
// （rescue-art-config の RESCUE_TEX_ALLY_SHIP と同じ鍵）・ほかの段は assets/ally-tier-art が初めて使う時に 1 回描く。ストアのドックと殴り込みの戦闘が同じ鍵を使う。何も import しない。
export type AllyTierArtId = 'dd' | 'cl' | 'ca' | 'bb' | 'av';
export const ALLY_TIER_TEX: Readonly<Record<AllyTierArtId, string>> = {
  dd: 'tex-destroyer-ally-us',
  cl: 'tex-ally-cruiser-cleveland',
  ca: 'tex-ally-cruiser-new-orleans',
  bb: 'tex-ally-battleship-north-carolina',
  av: 'tex-ally-tender-curtiss',
};
/** 段の id → 絵の鍵 */
export function allyTierTextureKey(tier: AllyTierArtId): string {
  return ALLY_TIER_TEX[tier];
}
/** ブラックキャット（黒い PBY）の絵の鍵と、照明弾の光の鍵 */
export const BLACK_CAT_TEX = 'tex-black-cat-pby';
