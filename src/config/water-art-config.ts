// 水と光の絵の定数（v0.13.16 の見本。航跡・雷跡・水柱・煙幕・探照灯・星弾）。見た目だけの値＝ゲームの強さの値ではない（data/*.json には置かない）。何も import しない。

/** 絵だけの乱数の種（ゲームの乱数とは別） */
export const ART_SEED_WATER = 7801;

/** 絵の鍵: 縦に続く帯（航跡・飛沫の幕・雷跡）・こま送りの集まり（水柱・泡の輪・煙）・海の面の起伏（1,024 px 角と、縮めた 512・256 px。いつもの海と照らされた海の 4 つの値を 1 枚に詰めた絵。使い方は systems/sea-shader） */
export const WATER_STRIP_KEY = 'tex-water-strip';
export const WATER_FLIP_KEY = 'tex-water-flip';
export const SEA_RELIEF_KEYS: readonly string[] = ['tex-sea-relief', 'tex-sea-relief-2', 'tex-sea-relief-4'];
/** 照らされた海の色: 波頭（わずかに冷たい白）と、水の体（青緑。谷は暗いまま） */
export const LIT_CREST_RGB: readonly [number, number, number] = [0.988, 0.988, 0.98];
export const LIT_BODY_RGB: readonly [number, number, number] = [0.165, 0.329, 0.455];
/** 灯りに照らされた海は、岸（海の外）へこの距離 m でなめらかに消える。陸の上は波の無い淡い光だけを、岸からこの距離 m まで */
export const SEA_SHORE_FADE_M = 70;
export const SEA_LAND_FADE_M = 90;
/** 縮めた起伏の絵へ替える論理のズームの境: [0] より引けば半分・[1] より引けば 1/4 の絵＝細かい波頭が溶け合う（引いた画面で粒に見えない） */
export const SEA_LEVEL_ZOOM: readonly number[] = [0.66, 0.46];

/**
 * 帯の絵（1024 × 512 px。縦は周期で続く）の列 [左 px, 幅 px]。1 枚にまとめる＝iPhone の描画（1 回に 1 枚しか貼れない）で貼り替えを減らす。
 * churn＝かき回された濃い泡・broken＝ほどけて穴の空いた泡・rags＝離れて漂う泡の切れ端（航跡は年を取るほどこの順に替わる）・arm＝斜めに開く波（内 → 外）・sheet＝滑走する艇の飛沫の幕（根元 → 外）・
 * curl＝艦首でめくれる波（船体の側 → 外）・plume＝艇尾の鶏の尾・track＝雷跡の新しい泡（古い泡は plume を薄く貼る）・ribbon＝大きい艦の後ろの平たい乱れた水の道（進む向きに長い筋。綿雲に見せない）・haze＝光の筋の霞（足し算の光）・flat＝一色（陰）。
 * 使う側は列の端から STRIP_PAD px 内側を読む（縮めた絵で隣の列がにじまない）
 */
export const STRIP_TEX_W = 1024;
export const STRIP_TEX_H = 512;
export const STRIP_PAD = 3;
export const STRIP_COL = {
  churn: [0, 128],
  broken: [128, 144],
  rags: [272, 144],
  arm: [416, 96],
  sheet: [512, 112],
  curl: [624, 80],
  plume: [704, 96],
  track: [800, 48],
  ribbon: [848, 64],
  haze: [912, 64],
  flat: [976, 32],
} as const;
export type StripName = keyof typeof STRIP_COL;
/** 列の左右の端の座標 0〜1（pad は内側へ詰める px） */
export function stripU(name: StripName, pad = STRIP_PAD): readonly [number, number] {
  const [x, w] = STRIP_COL[name];
  return [(x + pad) / STRIP_TEX_W, (x + w - pad) / STRIP_TEX_W];
}

/**
 * こま送りの絵の集まり（2048 × 1024 px）。[こまの数, 幅 px, 高さ px, 縮尺]: torp＝魚雷の命中の噴き上がり（横へも噴く、煤と火の混じる一番高い柱）・column＝主砲と爆弾の外れの白い柱・spout＝小口径の細い飛沫・
 * surge＝魚雷の命中の根元を這う波（上から見た横長の輪）・foam＝水面に広がって網目に裂ける泡の輪・ripple＝水面の衝撃のうねり・glow＝縁の溶ける光。
 * 煙は火の束の玉（systems/smoke-quads）・船体への命中は火の玉（systems/fire-kit）＝ここには無い
 */
export const FLIP_TEX_W = 2048;
export const FLIP_TEX_H = 1024;
export const FLIP_SHEET = {
  torp: { n: 11, w: 176, h: 352 },
  column: { n: 12, w: 120, h: 256 },
  foam: { n: 12, w: 160, h: 160 },
  spout: { n: 10, w: 60, h: 132 },
  surge: { n: 8, w: 168, h: 112 },
  ripple: { n: 1, w: 144, h: 144 },
  glow: { n: 1, w: 96, h: 96 },
} as const;
export type FlipName = keyof typeof FLIP_SHEET;
/** 柱の絵の根元（水面）は枠の下端からこの割合の高さ */
export const COLUMN_BASE_SHARE = 0.09;

/** 水柱の種類: torp＝魚雷の命中・column＝主砲と爆弾の外れ・spout＝小口径の外れ・launch＝魚雷が水に入る飛沫 */
export type SpoutKind = 'torp' | 'column' | 'spout' | 'launch' | 'dud';
/** 外れ弾の柱を船体の絵の外へ寄せる時の、舷からの間 m・自分の艇（滑走する小艇）に重なる柱の一番薄い濃さ */
export const SPOUT_CLEAR_M = 5;
export const SPOUT_VEIL = 0.42;
export interface SpoutArt {
  readonly sheet: 'torp' | 'column' | 'spout';
  /** 柱の秒（立ち上がって崩れ切るまで）・横幅の倍（絵の縦横の比に掛ける） */
  readonly lifeS: number;
  readonly wide: number;
  /** 根元を這う波の長い半径（柱の高さの割合。0 は無し） */
  readonly surgeR: number;
  /** 水面の泡の輪: 半径（柱の高さの割合）・秒・濃さ・色 */
  readonly foamR: number;
  readonly foamS: number;
  readonly foamA: number;
  readonly foamTint: number;
  /** 衝撃のうねりの秒 */
  readonly rippleS: number;
  /** 残る霧の濃さと色 */
  readonly mistA: number;
  readonly mistTint: number;
}
export const SPOUT_ART: Readonly<Record<SpoutKind, SpoutArt>> = {
  torp: { sheet: 'torp', lifeS: 2.6, wide: 1.12, surgeR: 0.6, foamR: 0.5, foamS: 5, foamA: 0.66, foamTint: 0xc4d6e6, rippleS: 1.5, mistA: 0.24, mistTint: 0x8c97a4 },
  column: { sheet: 'column', lifeS: 2.8, wide: 1.36, surgeR: 0, foamR: 0.42, foamS: 4, foamA: 0.62, foamTint: 0xd2e2f0, rippleS: 1.1, mistA: 0.2, mistTint: 0xb4c3d2 },
  spout: { sheet: 'spout', lifeS: 1.1, wide: 1.15, surgeR: 0, foamR: 0.34, foamS: 2.4, foamA: 0.6, foamTint: 0xd2e2f0, rippleS: 0, mistA: 0, mistTint: 0xffffff },
  launch: { sheet: 'spout', lifeS: 0.95, wide: 2.4, surgeR: 0, foamR: 1, foamS: 2.6, foamA: 0.75, foamTint: 0xe6f1fb, rippleS: 0, mistA: 0, mistTint: 0xffffff },
  dud: { sheet: 'spout', lifeS: 0.8, wide: 1.05, surgeR: 0, foamR: 0.62, foamS: 2.6, foamA: 0.95, foamTint: 0xe2eefa, rippleS: 0.6, mistA: 0, mistTint: 0xffffff },
};
/** 魚雷の命中の柱の枠（任務と殴り込み）: 4 本の扇がみな当たっても、立っている柱を使い直さない数 */
export const COLUMN_SLOTS = 6;
/** こまの進み = (年齢 / 柱の秒)^この冪: 小さいほど始めが速い（こまの時刻の詰め方＝assets/water-column-shape の 2 乗と対） */
export const SPOUT_AGE_POW = 0.5;
/** 船体に当たった柱の泡と波は、船体に沿ってこの倍に長く・横はこの倍に短く */
export const HULL_STRETCH: readonly [number, number] = [1.28, 0.86];
/** 水柱の高さ m: 魚雷の命中と主砲の外れの基準（size 1）・小口径の外れ（任務の今の絵の scale 1 あたり） */
export const COLUMN_TALL_M = 290;
/** 魚雷の命中は同じ size の白い柱より高い（一番高く、一番汚れた柱） */
export const TORP_TALL_MUL = 1.24;
export const SPOUT_TALL_PER_SCALE = 118;
/** 爆弾の外れの水柱（任務の空襲・水上機）の高さ m と、魚雷が水に入る飛沫の高さ m */
export const BOMB_TALL_M = 120;
export const LAUNCH_TALL_M = 15;
/** 魚雷の不発: 舷側に立つ細い水しぶきの高さ m（爆発した時の柱の 0.2 倍＝当たったが爆発しなかったと読める） */
export const DUD_TALL_M = 68;

/**
 * 雷跡（tex-water-strip の track と plume の列を通った道に貼る）: 魚雷のすぐ後ろだけが明るい黄で、数秒で海の色に溶けて切れ切れになる＝目は筋でなく黄の頭へ行く（大きい夜に針金の網に見えた）。
 * 1 本の点の数・幅 m [魚雷のすぐ後ろ, 広がり切り]・広がる秒・色 [黄の光, 泡, 海になじんだ古い泡]・黄が残る距離 m [濃い所まで, 泡の色まで]・濃さ（残る分 ＋ 新しい分 × exp(−秒 / FADE_S)）
 */
export const TRACK_CAP = 90;
export const TRACK_W: readonly [number, number] = [6.5, 17];
export const TRACK_SPREAD_S = 7;
export const TRACK_TINTS: readonly [number, number, number] = [0xffd95e, 0xdfe8e4, 0x5f7f98];
export const TRACK_HOT_M: readonly [number, number] = [70, 260];
export const TRACK_ALPHA = 0.95;
export const TRACK_REST = 0.06;
export const TRACK_FADE_S = 4.5;
/** 画面での最小の幅 px（引いても見越しの線が読める）と、それを守る秒（古い所は本当の幅のまま細る） */
export const TRACK_MIN_PX = 3.4;
export const TRACK_MIN_S = 4;
/** 新しい泡 → 切れ切れの泡へ替わる秒 [始まり, 終わり]・途切れが増える秒 [3 割, 7 割]・横へのゆらぎ m（年を取るほど） */
export const TRACK_BREAK_S: readonly [number, number] = [2.2, 6.5];
export const TRACK_GAP_S: readonly [number, number] = [6, 12];
export const TRACK_SWAY_M = 4;
/** 終わった魚雷（命中・不発・射程の終わり）の筋が消える秒 */
export const TRACK_END_S = 2.5;
/** 魚雷の頭の光: 暈と芯の直径 m・画面での最小 px・濃さ・色 */
export const TORP_HALO_M = 38;
export const TORP_HALO_PX = 34;
export const TORP_CORE_M = 13;
export const TORP_CORE_PX = 15;
export const TORP_HALO_TINT = 0xffc23a;
export const TORP_CORE_TINT = 0xffe06a;
/** 九三式（敵）: ほとんど航跡を引かない（雷跡の濃さの倍・色）が、頭は赤橙に光る＝脅威は見える */
export const LANCE_TRACK = 0.22;
export const LANCE_TRACK_TINT = 0x7f97ab;
export const LANCE_HALO_TINT = 0xff6a3c;
export const LANCE_CORE_TINT = 0xff9a66;

/**
 * 灯り（探照灯・星弾・照明弾・閃光）: 灯りの形に切った「照らされた海」（tex-sea-relief）を重ねる＝波が浮き上がり、谷は暗いまま（いくつ重なっても霧にならない）。空気の光（霞・真下の照り返し）は同じ 1 回の塗りで足す。
 * 見える広さは今までどおり論理の広さ（扇の角と射程・照明半径）で、縁の手前でやわらかく落ちて縁でちょうど 0（画素ごと。扇は外の BEAM_EDGE、溜まりは POOL_EDGE の割合）。
 */
export const BEAM_WATER_ALPHA = 0.92;
export const BEAM_WATER_TINT = 0xeaf1f7;
export const BEAM_EDGE = 0.29;
/** 昼の光の中の扇: 波の起伏を平らにする割合（夜の波頭のままでは、扇が見えずに光る鱗だけが散って見えた） */
export const BEAM_DAY_FLAT = 0.82;
/** 昼の扇の体の色（海に足す淡い光。水の青緑は足さない） */
export const BEAM_DAY_RGB: readonly [number, number, number] = [0.115, 0.125, 0.11];
/** 扇を射程に沿って割る四角の長さ m */
export const BEAM_ROW_M = 260;
/** 光の筋の濃さ（光源の近く → 先）と色 */
export const BEAM_HAZE_ALPHA = 0.32;
export const BEAM_HAZE_TINT = 0xfff1da;
/** 陸の上に残る、波の無い淡い光（扇・溜まり。暖かい灰） */
export const LAND_GLOW_TINT = 0xffeccc;
export const LAND_GLOW: readonly [number, number] = [0.15, 0.08];
/** 探照灯の灯（艦艇の上の光の玉）: 暈と芯の直径 m・濃さ・芯の色。船体の色の系統が残るよう小さく（火の光の上限 LIGHT_AIR_CAP 0.35 と同じ考え。大きい白い玉は赤い艦を白くした） */
export const LAMP_GLOW_M = 44;
export const LAMP_GLOW = 0.4;
export const LAMP_CORE_M = 16;
export const LAMP_CORE = 0.7;
export const LAMP_CORE_TINT = 0xfff6e2;
/**
 * 星弾・照明弾の光の溜まり（明るさの断面は systems/sea-shader の式。縁は最後の POOL_EDGE の割合でだけ落ちて照明半径でちょうど 0＝自分が光の中か外かが分かる）: 輪の分け数・濃さ・真下の照り返し（足す光）の濃さ・
 * 引いた画面での弱め [画面の px/m, 倍]（波頭が粒に見えないよう、柔らかく）・真下の照り返しの半径 m
 */
export const POOL_EDGE = 0.02;
export const POOL_SECTORS = 20;
/** これより小さい半径 m の溜まりは、升の角でなく画素ごとの式で塗る（断面の変わり方が升に対して急） */
export const POOL_BY_PIXEL_M = 1000;
export const POOL_GLOW = 0.26;
export const POOL_WATER_ALPHA = 0.95;
export const POOL_FAR: readonly [number, number] = [0.5, 0.9];
export const POOL_TINT = 0xd3e2ee;
export const POOL_GLOW_M = 330;
/** 重なった溜まりの弱め: 1 枚の濃さ ＝ 1 / (1 ＋ これ × 重なりの数)＝何枚重なっても、波頭の明るさは 1 枚の分。新しい星弾がともった時は、この速さ（1/秒）で追う（ほかの溜まりがぱっと暗くならない） */
export const POOL_CROWD = 1;
export const POOL_CROWD_RATE = 2.5;
/** 縁の無いやわらかい溜まり（味方の軽巡の星弾・魚雷艇の誘導の光。敵の星弾＝縁のある円と形で見分ける）が船体に重ねる光の弱め */
export const STAR_HULL_SHARE = 0.5;
/** 落下傘の光の玉: 高さ m（画面の上へずらす。燃える間に降りてくる）・降りる秒・揺れの幅 m と周期 秒・玉と暈の大きさ m */
export const FLARE_HEIGHT_M = 150;
export const FLARE_FALL_S = 25;
export const FLARE_SWAY_M = 11;
export const FLARE_SWAY_S = 5.2;
export const FLARE_CORE_M = 26;
/** 玉の芯の色と濃さ（暈と照り返しに足しても、暖かい乳白で止まる） */
export const FLARE_CORE_TINT = 0xffe6bd;
export const FLARE_CORE_ALPHA = 0.8;
export const FLARE_HALO_M = 270;
export const FLARE_HALO_TINT = 0xffc27c;
export const FLARE_HALO_ALPHA = 0.62;
/**
 * 火の光（砲口・爆発・燃える船体。枠の持ち主は systems/light-fx）が照らす海の見せ方。1 回の塗りで 2 つを足す（谷を塗りつぶさない＝海の青が茶色に濁らない）:
 * 波頭＝届く半径いっぱいの波頭が火の色に光る。画面の下（見る人の側）へは筋が LOBE_REACH 倍まで伸びて LOBE_GAIN 倍に光る（夜の水面の光の道）。
 * 照り返し＝火のすぐ近くの海が温かく明るむ
 */
export const FIRE_CREST_GAIN = 1.9;
/** 頂点の色は 1 までなので、強さはこの数で割って渡し、画素の式で掛け戻してから 1 で止める（先に止めると、強い火の照り返しが中心の小さい丸にしぼんだ） */
export const FIRE_CREST_SPAN = 3;
export const FIRE_SEA_SECTORS = 20;
export const FIRE_LOBE_GAIN = 1.5;
export const FIRE_LOBE_REACH = 1.2;
export const FIRE_SEA_GLOW = 0.55;
/** 月の照り返しの帯（月のある夜だけ。画面に固定した斜めの帯の中だけ波が青白く光る） */
export const MOON_GLADE_TINT = 0xb9d2ff;
export const MOON_GLADE_ALPHA: Readonly<Record<'dark' | 'half' | 'full' | 'day', number>> = { dark: 0, half: 0.34, full: 0.5, day: 0 };
/** 昼（us_07・夜明けの後）の波頭の朝の光: 色と濃さ（画面の全部。右寄りが明るい） */
export const DAY_GLADE_TINT = 0xdfeaf2;
export const DAY_GLADE_ALPHA = 0.5;
/** 沈む船体が海に呑まれる線の泡（systems/wreck-foam）: 湧いて広がる 1 回の秒・直径（船幅の倍 [始め, 終わり]）・使うこま [始め, 終わり]・濃さと色 */
export const WRECK_FOAM_S = 1.8;
export const WRECK_FOAM_BEAMS: readonly [number, number] = [2.2, 3.4];
export const WRECK_FOAM_FRAMES: readonly [number, number] = [1, 8];
export const WRECK_FOAM_ALPHA = 0.9;
export const WRECK_FOAM_TINT = 0xd6e6f6;
/** 沈み切った切れ端の泡が消えるまでの秒 */
export const WRECK_FOAM_OUT_S = 2.4;
/** 呑まれる線そのもの（systems/wreck-line）: 横の刻み・うねり（船幅の倍）・泡の帯の厚み [ほどけた泡, 濃い泡]（船幅の倍）と濃さ・両脇で沈んだ側へ回り込む深さ */
export const WRECK_LINE_ROWS = 14;
export const WRECK_LINE_SWAY = 0.085;
export const WRECK_LINE_THICK: readonly [number, number] = [0.66, 0.36];
export const WRECK_LINE_ALPHA: readonly [number, number] = [0.75, 0.95];
export const WRECK_LINE_DEEP = 0.7;
/** 濡れて暗い甲板: 線から甲板の上へ消えるまでの長さ（船幅の倍）・濃さ・色 [夜, 昼] */
export const WRECK_LINE_WET = 0.42;
export const WRECK_WET_ALPHA = 0.86;
export const WRECK_WET_TINTS: readonly [number, number] = [0x0a1a28, 0x2c4a60];
/** 柱の崩れた後の霧（火の束の煙の玉）が風（config/fire-art-config の WIND_*。どの煙とも同じ風）に乗る割合 */
export const MIST_WIND = 0.7;
/**
 * 煙幕（core/smoke の煙の円 1 つに煙の玉を 4 枚）: 縁のほつれ（円の EDGE 倍まで淡く届く＝円の並びに見えない）→ 下の暗い塊 → 中の塊 → 月に照らされた頂。全部の煙をこの順に重ねる＝1 つの土手に見える。
 * 円の半径の内はどこも隠れて見える（論理の広さ。濃さ 0.8 以上）。煙はどの煙とも同じ風の SCREEN_WIND 倍で風下へ流れるが、ずれは円の半径の DRIFT_MAX 倍まで（隠れる広さに嘘をつかない）。
 * 新しい煙（艇尾の側）は明るくもくもくと盛り上がり、古い煙は平たく灰色に。
 * 夜の色は青みの無い白に近い灰（v0.13.16 IP1: 青い灰は海と航跡の泡に溶け、使っている間も分からなかった）。濃さは消える直前の SCREEN_FADE_S 秒まで保つ
 */
export interface ScreenLayer {
  /** 絵の体の半径（円の半径の倍）・色 [新しい, 古い]・濃さ [新しい, 古い]・コマ [始め, 終わり]・回る速さ・画面の上への持ち上げ（円の半径の倍） */
  readonly size: number;
  readonly tint: readonly [number, number];
  readonly alpha: readonly [number, number];
  readonly frame: readonly [number, number];
  readonly spin: number;
  readonly lift: number;
  /** 大きさのばらつき（±）と、円いくつに 1 つ置くか [間, 番]（光の当たる塊は飛び飛び＝同じ大きさの粒が並んで見えない・塗りも減る） */
  readonly vary: number;
  readonly every: readonly [number, number];
  /** 無くても煙幕の広さが分かる細部（絵の重さの段 1 から描かない） */
  readonly fine: boolean;
}
export const SCREEN_LAYERS: readonly ScreenLayer[] = [
  { size: 1.6, tint: [0xacadab, 0x949694], alpha: [0.4, 0.32], frame: [4.6, 7], spin: 0.09, lift: -0.02, vary: 0.13, every: [1, 0], fine: true },
  { size: 1.24, tint: [0xbdbebb, 0xa5a7a6], alpha: [0.9, 0.86], frame: [2.4, 5], spin: 0.05, lift: -0.06, vary: 0.1, every: [1, 0], fine: false },
  { size: 0.99, tint: [0xdfdfda, 0xc0c2c0], alpha: [0.74, 0.56], frame: [1.6, 5.2], spin: -0.08, lift: 0.1, vary: 0.24, every: [2, 0], fine: false },
  { size: 0.98, tint: [0xf0efe9, 0xd2d3cf], alpha: [0.5, 0.22], frame: [2, 5.6], spin: 0.1, lift: 0.24, vary: 0.2, every: [2, 1], fine: true },
];
/** 昼の光の中の煙幕の層ごとの色 [新しい, 古い]（夜明けの明るさで夜の色から移る。昼の海より明るい、白い煙の土手）。濃さは同じ＝隠れる広さは変わらない */
export const SCREEN_DAY_TINTS: readonly (readonly [number, number])[] = [[0xc2d0dc, 0xaebccb], [0xb9c8d5, 0xa8b7c5], [0xcfdce7, 0xb8c5d2], [0xe2ecf4, 0xc6d2dd]];
/** 昼の煙の中に回る淡い光（玉ごとに足す。半径の倍・色・濃さ）と、頂の塊を淡くする割合（くぼみの影を和らげる） */
export const SCREEN_DAY_HAZE = { r: 1.25, tint: 0x9aaabb, alpha: 0.42 } as const;
export const SCREEN_DAY_SOFT = 0.42;
export const SCREEN_GROW_S = 1.6;
/** 煙が薄れ始める残りの秒（それまでは濃いまま＝遮っている間は目で分かる） */
export const SCREEN_FADE_S = 5;
export const SCREEN_WIND = 0.24;
export const SCREEN_DRIFT_MAX = 0.25;
/** 画面の上の縁の暗がり（systems/hud-veil。HUD の字の下・世界の上）: 縁の濃さと色・0 になる論理の y */
export const HUD_VEIL_ALPHA = 0.4;
export const HUD_VEIL_TINT = 0x050a16;
export const HUD_VEIL_Y = 136;
