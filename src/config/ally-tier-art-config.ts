// 殴り込みの友軍艦の段ごとの絵の鍵（v0.13.1 S2。ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」）。駆逐艦は今の味方の青いフレッチャー級
// （rescue-art-config の RESCUE_TEX_ALLY_SHIP と同じ鍵）・ほかの段は assets/ally-tier-art が初めて使う時に 1 回描く。ストアのドックと殴り込みの戦闘が同じ鍵を使う。何も import しない。
export type AllyTierArtId = 'dd' | 'cl' | 'ca' | 'bb' | 'av';
export const ALLY_TIER_TEX: Readonly<Record<AllyTierArtId, string>> = {
  dd: 'tex-destroyer-ally-us',
  cl: 'tex-ally-cruiser-cleveland',
  ca: 'tex-ally-cruiser-baltimore',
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
 * 色（v0.13.1 IP2。ユーザーの言葉「ブラックキャットが黒色でとても見づらいです。見えるようにしてください」: 胴と翼は暗い灰青＝夜の機のまま・縁は明るい灰の太い線＝暗い海の上で形が読める。
 * S2 の艶のない黒 0x111419 と縁 0x46525f は海に溶けた）
 */
export const BLACK_CAT_SPAN_M = 31.7;
export const BLACK_CAT_LENGTH_M = 19.5;
export const BLACK_CAT_TEX_DENSITY = 2;
export const BLACK_CAT_COLORS = { body: 0x4b5866, rim: 0xd2dce6, engine: 0x34404c, prop: 0xc0ccd8, glass: 0x9fb4c8 } as const;
/** 縁の線の太さ（全長 39 単位の何単位か。S2 は 1.1） */
export const BLACK_CAT_RIM_UNITS = 1.8;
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
/** v0.13.1 IP4: 基地へ帰るブラックキャットの薄れの刻み（25＝4% 刻み。濃さが変わった時だけ setAlpha） */
export const RAID_CAT_FADE_STEPS = 25;
/** v0.13.1 IP2: 当たった爆弾の爆発を艦の上に寄せる倍率（外れの水柱のずれ BLACK_CAT_SPLASH_OFFSETS_M × これ） */
export const BLACK_CAT_BOMB_HIT_SPREAD = 0.2;
