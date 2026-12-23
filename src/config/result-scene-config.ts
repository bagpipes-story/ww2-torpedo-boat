// Result の一枚絵の色と置き場（v0.13.6。見せ方の値で、ゲームの強さの値ではない）。描き方は assets/result-art、海・陸・艇の描き方は assets/poster-*。座標は 1584 × 720 の絵の px。
import type { PosterPalette, PosterShipKind } from './title-poster-types';

/** 水平線の y と、自艇の喫水線の y */
export const RESULT_HORIZON = 276;
export const RESULT_WATER_Y = 426;
/** 日の昇る所（水平線の下。光だけを描き、日の丸も光の筋も描かない＝旭日の意匠に見せない） */
export const RESULT_SUN_X = 1300;
/** 艇の様子の字の右端（幅 1280 の画面。航跡をここまでに薄く） */
export const RESULT_TEXT_X = 822;
/** 自艇の長さ px（米の艇・日本の艇） */
export const RESULT_BOAT_LEN = { us: 470, jp: 410 } as const;
/** 昼の任務（空の色を任務の一枚絵から取る） */
export const RESULT_DAY_MISSIONS: readonly string[] = ['us_07', 'jp_03'];

export function resultBoatKind(id: string): PosterShipKind {
  return id === 'us_07' ? 'higgins' : id.startsWith('jp') ? 'jp_mtb' : 'pt';
}

export const RESULT_PALETTES: Readonly<Record<'home' | 'first' | 'cold', PosterPalette>> = {
  /** 朝焼け（夜明けを過ぎて達成）: 上は夜の藍のまま、水平線だけが焼ける */
  home: { skyTop: 0x0a1430, skyMid: 0x35406a, skyLow: 0xe3935e, stars: 110, cloudLit: 0xe89c74, cloudDark: 0x232a4a, land: 0x17162b, landLit: 0xffb988, haze: 0xffbe8a, hazeA: 0.46, seaFar: 0xa8745f, seaMid: 0x2f3a58, seaNear: 0x0a1222, seaGlint: 0xffd9b4, seaDark: 0x0b0a18, hull: 0x0e0c17, rim: 0xffc18a },
  /** 夜明け前に達成: 星が残り、水平線にわずかな赤み */
  first: { skyTop: 0x050a1a, skyMid: 0x16243f, skyLow: 0x946a62, stars: 260, cloudLit: 0x9a6c60, cloudDark: 0x0d1526, land: 0x0b0e1a, landLit: 0xb88470, haze: 0xb07a68, hazeA: 0.42, seaFar: 0x5a4c55, seaMid: 0x1a2740, seaNear: 0x060c18, seaGlint: 0xd8bca8, seaDark: 0x050911, hull: 0x090b13, rim: 0xd09a7c },
  /** 色の無い朝（帰ったが未達・夜明けの後に失った） */
  cold: { skyTop: 0x0a1119, skyMid: 0x24323f, skyLow: 0x7f8f99, stars: 24, cloudLit: 0x8596a0, cloudDark: 0x141d27, land: 0x0f161d, landLit: 0x7f929e, haze: 0x93a2aa, hazeA: 0.42, seaFar: 0x5b6b76, seaMid: 0x22303c, seaNear: 0x070c13, seaGlint: 0xb4c4ce, seaDark: 0x070b11, hull: 0x0b1016, rim: 0x9fb2be },
};
/** 任務の一枚絵の色から、灰へ寄せる割合と、暗くする割合（夜・昼） */
export const RESULT_DRAIN = { gray: 0.45, night: 0.12, day: 0.42 } as const;
