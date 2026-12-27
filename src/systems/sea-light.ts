// 灯り: 探照灯の扇・星弾と照明弾の光の溜まり・火が照らす海。持ち主が作った Image（位置・向き・大きさ・濃さ・見える／見えないは今のまま）は値を読む所にして、絵は画面ごとの 3 枚の層がまとめて描く
// （海の上＝照らされた海 → 光の筋 → 光の玉・艦の上の探照灯の灯・落下傘の玉）。灯りごとに描くと絵を 3 回ずつ替えることになり、探照灯 7 本と星弾 15 発の夜の描画の回数が 40 回増えた（iPhone は 1 回に 1 枚の絵しか貼れない）。
// 中身は「照らされた海」（tex-sea-lit。いつもの海と同じ波・同じ流れ）を灯りの形の格子に貼った物＝灯りの中だけ波が浮き上がる。灰色を塗り重ねないので、扇が何本重なっても夜は暗いまま。
// 見える広さ＝論理の広さ（扇の角 cone_deg・射程・照明半径）。火（砲口・爆発・燃える船体）が照らす海も同じ層（どの光がいつ・どれだけ明るいかは systems/light-fx が決める）。
// Canvas のレンダラーでは差し替えない（今までの絵のまま）。描き方は sea-light-draw。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { FX_DEPTH } from '../config/fx-depth-config';
import { SEARCHLIGHT_ALPHA, STARSHELL_ALPHA } from '../config/ui-config';
import {
  BEAM_ACROSS, BEAM_ALONG, BEAM_HAZE_TINT, FLARE_CORE_M, FLARE_FALL_S, FLARE_HALO_ALPHA, FLARE_HALO_M, FLARE_HALO_TINT, FLARE_HEIGHT_M, FLARE_SWAY_M, FLARE_SWAY_S, LAMP_CORE, LAMP_CORE_M, LAMP_CORE_TINT, LAMP_GLOW, LAMP_GLOW_M,
  POOL_CROWD, POOL_GLOW_M, POOL_RADIAL, POOL_TINT, SOFT_RADIAL, SEA_CREST_KEY, SEA_LIT_KEY, WATER_FLIP_KEY, WATER_STRIP_KEY,
} from '../config/water-art-config';
import type { LitProbe } from './hull-water-side';
import type { LightSlots } from './light-slots';
import { addQuadLayer, glTextureOf, muteImage, type QuadPen } from './quad-pen';
import { drawBeamHaze, drawBeamWater, drawFireSea, drawGlow, drawPool } from './sea-light-draw';
import { seaPhase } from './sea-phase';
import { hullsLit } from './ship-lights';

type Img = Phaser.GameObjects.Image;
export interface LitBeam { readonly img: Img; readonly base: number; readonly lamp: boolean }
/** 光の溜まりと、その落下傘の玉（flare）。bx・by・born＝今燃えている 1 発の位置とともった時（位置が変わったら新しい 1 発） */
export interface LitPool { readonly img: Img; readonly base: number; readonly flare: boolean; readonly heightM: number; /** 0 より大きい＝縁の無いやわらかい溜まり（半径 m。Image の大きさは読まない・Image は自分でも描く） */ readonly softM: number; bx: number; by: number; born: number; /** 重なりの分の弱め 0〜1（毎フレーム書く） */ share: number }
interface Core { readonly img: Img; readonly base: number }

const TAU = Math.PI * 2;
/** 波頭の色: 灯りの色を涼しい白 POOL_TINT へ 7 割寄せる（暖かい灯りの波頭が黄の粒に見えない。灯りの色は玉と照り返しで見せる） */
const cool = (o: Img, sh: number): number => Math.round(((POOL_TINT >> sh) & 255) * 0.7 + ((o.tintTopLeft >> sh) & 255) * 0.3) << sh;
const rgbOf = (o: Img): number => cool(o, 16) | cool(o, 8) | cool(o, 0);
/** 岸で切れた筋の、残っている長さの割合（持ち主が Image を灯の側から setCrop した時。切れていなければ 1） */
export const beamCut = (o: Img): number => (o.isCropped ? (o as unknown as { _crop: { height: number } })._crop.height / o.frame.height : 1);
const radiusOf = (p: LitPool): number => (p.softM > 0 ? p.softM : p.img.displayWidth / 2);
const haloOf = (o: Img): number => (o.tintTopLeft === 0xffffff ? FLARE_HALO_TINT : o.tintTopLeft);

/** 画面 1 つの灯りの束（作るのは最初の灯りの時） */
class LightStack {
  readonly beams: LitBeam[] = [];
  readonly pools: LitPool[] = [];
  readonly cores: Core[] = [];
  readonly fires: LightSlots[] = [];

  constructor(scene: Phaser.Scene, private readonly sea: unknown, private readonly crest: unknown, private readonly strip: unknown, private readonly flip: unknown) {
    addQuadLayer(scene, FX_DEPTH.seaLight, (pen) => this.drawSea(pen));
    addQuadLayer(scene, FX_DEPTH.lamp, (pen) => this.drawLamps(pen));
    addQuadLayer(scene, FX_DEPTH.flareBall, (pen) => this.drawFlares(pen));
  }

  /**
   * 点 (x, y) を照らす一番強い灯り: out ＝ [灯りから遠ざかる向き x, y, 強さ 0〜1, 影の伸び 0〜1]。reach m より近い灯り（自分の探照灯）は数えない。
   * 描いている広さ（扇の角と射程・照明半径）と同じ断面で読む＝影が出ている船体は本当に灯りの中
   */
  readonly probe: LitProbe = (x, y, reach, out) => {
    out[2] = 0;
    for (const b of this.beams) {
      const o = b.img;
      if (!o.visible) continue;
      const a = (o.angle * Math.PI) / 180;
      const dx = x - o.x;
      const dy = y - o.y;
      const f = dx * Math.sin(a) - dy * Math.cos(a);
      if (f <= reach || f >= o.displayHeight * beamCut(o)) continue;
      const q = Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) / ((f * o.displayWidth) / 2 / o.displayHeight);
      if (q >= 1) continue;
      const k = Math.min(1, o.alpha / b.base) * section(BEAM_ACROSS, q) * Math.min(1, section(BEAM_ALONG, f / o.displayHeight) * 1.2);
      if (k <= out[2]!) continue;
      const d = Math.hypot(dx, dy);
      out[0] = dx / d;
      out[1] = dy / d;
      out[2] = k;
      out[3] = 1;
    }
    for (const p of this.pools) {
      const o = p.img;
      if (!o.visible) continue;
      const dx = x - o.x;
      const dy = y - o.y;
      const R = radiusOf(p);
      const d = Math.hypot(dx, dy);
      if (d >= R || d < 4) continue;
      const k = 0.85 * Math.min(1, o.alpha / p.base) * Math.min(1, section(p.softM > 0 ? SOFT_RADIAL : POOL_RADIAL, d / R) * 1.5);
      if (k <= out[2]!) continue;
      out[0] = dx / d;
      out[1] = dy / d;
      out[2] = k;
      out[3] = Math.min(1, 0.25 + (1.5 * d) / R); // 高い所の光＝真下に近いほど影は短い
    }
  };

  /** 光の溜まりが何枚も重なる所（星弾が続けて撃たれた艦のまわり）は、重なった数だけ 1 枚ずつを弱める＝夜が青緑に明るくならない・真下の照り返しが白く飛ばない */
  private crowd(): void {
    for (const p of this.pools) {
      if (!p.img.visible) continue;
      const R = radiusOf(p);
      let n = 0;
      for (const q of this.pools) {
        if (q === p || !q.img.visible) continue;
        const d = Math.hypot(q.img.x - p.img.x, q.img.y - p.img.y);
        if (d < R) n += (1 - d / R) * Math.min(1, q.img.alpha / q.base);
      }
      p.share = 1 / (1 + POOL_CROWD * n);
    }
  }

  /** 海の上: 同じ絵を使う灯りをまとめて 4 回（照らされた海・火に光る波頭・光の筋・光の玉） */
  private drawSea(pen: QuadPen): void {
    this.crowd();
    pen.use(this.sea);
    for (const b of this.beams) if (b.img.visible) drawBeamWater(pen, b.img.x, b.img.y, b.img.angle, b.img.displayHeight, b.img.displayWidth / 2 / b.img.displayHeight, Math.min(1, b.img.alpha / b.base), beamCut(b.img));
    for (const p of this.pools) if (p.img.visible) drawPool(pen, p.img.x, p.img.y, radiusOf(p), p.softM > 0 ? p.img.tintTopLeft : rgbOf(p.img), p.share * Math.min(1, p.img.alpha / p.base), p.softM > 0);
    pen.use(this.crest);
    for (const L of this.fires) for (let i = 0; i < L.n; i++) if (L.now[i]! > 0) drawFireSea(pen, L, i, false);
    pen.use(this.strip);
    for (const b of this.beams) if (b.img.visible) drawBeamHaze(pen, b.img.x, b.img.y, b.img.angle, b.img.displayHeight, b.img.displayWidth / 2 / b.img.displayHeight, Math.min(1, b.img.alpha / b.base), beamCut(b.img));
    pen.use(this.flip);
    for (const p of this.pools) {
      const o = p.img;
      const d = Math.min(POOL_GLOW_M, radiusOf(p) * 0.6) * 2;
      if (o.visible && pen.near(o.x, o.y, d)) drawGlow(pen, o.x, o.y, d, haloOf(o), 0.26 * p.share * Math.min(1, o.alpha / p.base)); // 真下の照り返し
    }
    for (const L of this.fires) for (let i = 0; i < L.n; i++) if (L.now[i]! > 0) drawFireSea(pen, L, i, true);
  }

  /** 艦艇の上: 探照灯の灯 */
  private drawLamps(pen: QuadPen): void {
    pen.use(this.flip);
    for (const b of this.beams) {
      const o = b.img;
      if (!b.lamp || !o.visible || !pen.near(o.x, o.y, 120)) continue;
      const k = Math.min(1, o.alpha / b.base);
      const a = (o.angle * Math.PI) / 180;
      drawGlow(pen, o.x + Math.sin(a) * 6, o.y - Math.cos(a) * 6, LAMP_GLOW_M, BEAM_HAZE_TINT, LAMP_GLOW * k);
      drawGlow(pen, o.x + Math.sin(a) * 6, o.y - Math.cos(a) * 6, LAMP_CORE_M, LAMP_CORE_TINT, LAMP_CORE * k);
    }
  }

  /** 機の下: 落下傘の玉（燃える間に揺れながら降りてくる）と、自分で動く玉 */
  private drawFlares(pen: QuadPen): void {
    pen.use(this.flip);
    for (const p of this.pools) if (p.flare) this.drawBall(pen, p);
    for (const c of this.cores) {
      const o = c.img;
      if (!o.visible || !pen.near(o.x, o.y, FLARE_HALO_M)) continue;
      const k = Math.min(1, o.alpha / c.base);
      drawGlow(pen, o.x, o.y, FLARE_HALO_M * 0.6 * (1 + 0.05 * Math.sin(seaPhase.t * 2.1 + o.x)), o.tintTopLeft, 0.45 * k);
      drawGlow(pen, o.x, o.y, FLARE_CORE_M * 1.7, 0xfff6e2, 0.85 * k);
    }
  }

  private drawBall(pen: QuadPen, p: LitPool): void {
    const img = p.img;
    if (!img.visible) {
      p.bx = NaN;
      return;
    }
    if (img.x !== p.bx || img.y !== p.by) {
      p.bx = img.x;
      p.by = img.y;
      p.born = seaPhase.t;
    }
    const age = seaPhase.t - p.born;
    const k = Math.min(1, img.alpha / p.base) * Math.min(1, age / 0.9);
    const h = p.heightM * (1 - 0.8 * Math.min(1, age / FLARE_FALL_S));
    const w = (age / FLARE_SWAY_S) * TAU + p.bx * 0.01;
    const x = p.bx + Math.sin(w) * FLARE_SWAY_M;
    const y = p.by - h + Math.cos(w * 2) * FLARE_SWAY_M * 0.18;
    if (!pen.near(x, y, FLARE_HALO_M)) return;
    const breathe = 1 + 0.05 * Math.sin(age * 2.1) + 0.03 * Math.sin(age * 3.7);
    drawGlow(pen, x, y, FLARE_HALO_M * breathe, haloOf(img), FLARE_HALO_ALPHA * k * p.share);
    drawGlow(pen, x, y, FLARE_CORE_M * 2, 0xfff6e2, 0.9 * k);
  }
}

/** 断面の表（位置 → 明るさ）を読む */
function section(S: readonly (readonly [number, number])[], x: number): number {
  for (let i = 1; i < S.length; i++) {
    const [b, v] = S[i]!;
    if (x <= b) return S[i - 1]![1] + ((v - S[i - 1]![1]) * (x - S[i - 1]![0])) / (b - S[i - 1]![0]);
  }
  return 0;
}

const stacks = new WeakMap<Phaser.Scene, LightStack>();

/** この画面の灯りの束（WebGL でなければ null＝元の絵のまま） */
function stackOf(scene: Phaser.Scene): LightStack | null {
  const had = stacks.get(scene);
  if (had) return had;
  ensureFxArt(scene);
  const sea = glTextureOf(scene, SEA_LIT_KEY);
  const crest = glTextureOf(scene, SEA_CREST_KEY);
  const strip = glTextureOf(scene, WATER_STRIP_KEY);
  const flip = glTextureOf(scene, WATER_FLIP_KEY);
  if (sea === null || crest === null || strip === null || flip === null) return null;
  const s = new LightStack(scene, sea, crest, strip, flip);
  stacks.set(scene, s);
  scene.events.once('shutdown', () => stacks.delete(scene)); // 層は画面と一緒に消える（同じ Scene が次の出撃でまた使われる）
  return s;
}

/** この画面の灯り（探照灯の筋と光の溜まり）。船体を照らす側（systems/hull-lights）が、海に描いている物と同じ場所・広さ・明るさで読む。灯りがまだ無ければ null */
export function litSourcesOf(scene: Phaser.Scene): { readonly beams: readonly LitBeam[]; readonly pools: readonly LitPool[] } | null {
  return stacks.get(scene) ?? null;
}

/** この画面の灯りを読む口（灯りがまだ 1 つも無ければ null）。船体の長い影（systems/hull-water-side）が使う */
export function litProbeOf(scene: Phaser.Scene): LitProbe | null {
  return stacks.get(scene)?.probe ?? null;
}

/** 列へ足す（絵は束が描く・Image が消えたら列から外す） */
function join<T extends { readonly img: Img }>(list: T[], item: T): void {
  list.push(item);
  muteImage(item.img);
  item.img.once('destroy', () => list.splice(list.indexOf(item), 1));
}

/** 探照灯の扇の Image（原点は光源・角度 0 が北・大きさは射程）を光の筋に。lamp は光源の輝き（艦艇の上）も出すか */
export function dressBeam(scene: Phaser.Scene, img: Img, baseAlpha = SEARCHLIGHT_ALPHA, lamp = true): Img {
  const s = stackOf(scene);
  if (s) join(s.beams, { img, base: baseAlpha, lamp });
  return img;
}

/** 星弾・照明弾の円の Image（大きさは照明半径の 2 倍）を光の溜まりと落下傘の玉に。色は Image の tint（無ければ暖かい白） */
export function dressPool(scene: Phaser.Scene, img: Img, baseAlpha = STARSHELL_ALPHA, flare = true, heightM = FLARE_HEIGHT_M): Img {
  const s = stackOf(scene);
  if (s) join(s.pools, { img, base: baseAlpha, flare, heightM, softM: 0, bx: NaN, by: NaN, born: 0, share: 1 });
  return img;
}

/** 照明半径の規則を持たない光（味方の軽巡の星弾・魚雷艇の誘導）の下の海: Image の位置・色・濃さを読み、半径 radiusM の縁の無いやわらかい溜まりを海に描く。船体の絵が光を受ける時は Image は描かない（船体は systems/hull-lights が同じ光で照らす）。受けられない時は Image が船体の光を重ねる */
export function castPool(scene: Phaser.Scene, img: Img, baseAlpha: number, radiusM: number): void {
  const s = stackOf(scene);
  if (!s) return;
  const item: LitPool = { img, base: baseAlpha, flare: false, heightM: FLARE_HEIGHT_M, softM: radiusM, bx: NaN, by: NaN, born: 0, share: 1 };
  s.pools.push(item);
  if (hullsLit()) muteImage(img);
  img.once('destroy', () => s.pools.splice(s.pools.indexOf(item), 1));
}

/** 自分で動く落下傘の玉の Image（ブラックキャットの照明弾）を縁の溶ける光の玉に */
export function dressFlareCore(scene: Phaser.Scene, img: Img, baseAlpha: number): Img {
  const s = stackOf(scene);
  if (s) join(s.cores, { img, base: baseAlpha });
  return img;
}

/** 火の光（砲口・爆発・燃える船体）の枠を海の上の層へ渡す。枠の持ち主は systems/light-fx（ここは読んで描くだけ＝海の上の火の光はこの 1 か所だけ）。戻りは外す口 */
export function addSeaLights(scene: Phaser.Scene, L: LightSlots): () => void {
  const s = stackOf(scene);
  if (!s) return () => {};
  s.fires.push(L);
  return () => {
    const i = s.fires.indexOf(L);
    if (i >= 0) s.fires.splice(i, 1);
  };
}
