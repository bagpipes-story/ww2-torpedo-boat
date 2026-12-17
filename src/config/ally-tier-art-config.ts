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
/** ブラックキャット（黒い PBY）の絵の鍵（照明弾の光は星弾の絵 TEXTURE_KEYS.starshell を色で） */
export const BLACK_CAT_TEX = 'tex-black-cat-pby';
/**
 * ブラックキャットの絵（PBY-5A の上から見た形。assets/ally-tier-art が水上機母艦のいる夜に 1 回描く）: 翼幅・全長（m。× sprite_scale の世界単位）・画素の密度（艦の絵と同じ 2）・
 * 色（艶のない黒＝夜の海に溶ける。縁・発動機・風防だけ少し明るい＝暗い海の上で形が読める）
 */
export const BLACK_CAT_SPAN_M = 31.7;
export const BLACK_CAT_LENGTH_M = 19.5;
export const BLACK_CAT_TEX_DENSITY = 2;
export const BLACK_CAT_COLORS = { body: 0x111419, rim: 0x46525f, engine: 0x272e37, prop: 0x8a96a3, glass: 0x5d6c7c } as const;
/**
 * ブラックキャットの照明弾と爆弾の見せ方（systems/raid-cat-view。世界の値ではない）: 落下傘の照明弾の光の半径（m）・芯の半径（m）・光の色・芯の濃さ・漂う速さ（m／世界の時計 nowS の秒＝実秒。機の向きへ）、
 * 爆弾の水柱 2 つ（的の艦の脇。機の向きの前へ・右へ m）、照明弾の枠（機 1 機に 2 つ＝照明弾 20 秒・航過の間 15 秒）
 */
export const BLACK_CAT_FLARE_RADIUS_M = 800;
export const BLACK_CAT_FLARE_CORE_M = 14;
export const BLACK_CAT_FLARE_TINT = 0xfff2d0;
export const BLACK_CAT_FLARE_CORE_ALPHA = 0.95;
export const BLACK_CAT_FLARE_DRIFT_MPS = 6;
export const BLACK_CAT_SPLASH_OFFSETS_M: readonly (readonly [number, number])[] = [[-38, 30], [32, -26]];
export const BLACK_CAT_FLARES_PER_CAT = 2;
