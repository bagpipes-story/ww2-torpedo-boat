// 右の押す盤の置き場と当たり（v0.13.20。純粋。tests/hud-pads）: 魚雷は右下の角・その左に機銃（ユーザーの決め v0.6.8）・扇は魚雷の下（v0.5.1）・技能は魚雷の上に縦一列（同）。
// 技能の段は 13 任務で同じ＝下から 煙幕・見張り・消火・識別（煙幕の無い艇はそこを空ける＝親指が覚えた所に別の物が来ない。jp_03 だけは煙幕の段に切替）。殴り込みは 煙幕・切替・見張り。当たりは「その点に一番近い盤が 1 つだけ受ける」＝丸の角や隙間に死んだ所が無い。
import { PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from './hud-dial-config';

export type SkillKind = 'smoke' | 'switch' | 'lookout' | 'douse' | 'identify';
export type PadId = 'torpedo' | 'gun' | 'fan' | SkillKind;
export const SKILL_ORDER: readonly SkillKind[] = ['smoke', 'switch', 'lookout', 'douse', 'identify'];
export interface PadSpot { readonly kind: SkillKind; readonly x: number; readonly y: number }

/** 技能の列（下から）。W は論理幅 */
export function skillSpots(W: number, has: Readonly<Partial<Record<SkillKind, boolean>>>): PadSpot[] {
  const raid = has.smoke === true && has.switch === true; // 煙幕も切替もある＝1 段ずつ上へ
  return SKILL_ORDER.filter((k) => has[k]).map((kind) => ({ kind, x: W - PAD_SKILL.dx, y: PAD_SKILL.y0 - PAD_SKILL.pitch * (STEP[kind] + (raid && kind !== 'smoke' ? 1 : 0)) }));
}
/** 段（下から）: 切替は煙幕の段を借りる */
const STEP: Readonly<Record<SkillKind, number>> = { smoke: 0, switch: 0, lookout: 1, douse: 2, identify: 3 };
/** いちばん下の段の盤だけ、魚雷の上の隙間まで受ける px */
export const belowOf = (y: number): number => (y === PAD_SKILL.y0 ? HIT.below : 0);
/** 扇の 3 つ（狭・中・広）の真ん中どうしの間 px と、点 x に一番近い 1 つ */
export const FAN_STEP = 40;
export const fanCellAt = (W: number, x: number): number => Math.min(2, Math.max(0, Math.round((x - (W - PAD_FAN.dx)) / FAN_STEP) + 1));

/** 当たりの半径（魚雷・機銃）と、扇の上端・列の左端・一番下の技能が魚雷の上の隙間まで受ける分 */
export const HIT = { torpedo: 82, gun: 70, fanTop: 637, fanX: 74, columnX: 138, below: 26 } as const;

/** 点 (x, y) を受ける盤（無ければ null）。fan は扇の盤があるか */
export function padAt(W: number, spots: readonly PadSpot[], fan: boolean, x: number, y: number): PadId | null {
  const tx = x - (W - PAD_TORPEDO.dx);
  const ty = y - PAD_TORPEDO.y;
  if (fan && y >= HIT.fanTop && Math.abs(x - (W - PAD_FAN.dx)) <= HIT.fanX) return 'fan';
  const gx = x - (W - PAD_GUN.dx);
  const gy = y - PAD_GUN.y;
  const dt = Math.hypot(tx, ty);
  const dg = Math.hypot(gx, gy);
  if (dt <= HIT.torpedo && dt - PAD_TORPEDO.r <= dg - PAD_GUN.r) return 'torpedo';
  if (dg <= HIT.gun) return 'gun';
  if (x < W - HIT.columnX) return null;
  const half = PAD_SKILL.pitch / 2;
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i]!;
    if (y > s.y - half && y <= s.y + half + belowOf(s.y)) return s.kind;
  }
  return null;
}

/** 発射管の弧（魚雷の円の外・左上。親指の外）: 半径・太さ・1 本の角の半分・隣との角・並びの真ん中（度。0＝上・時計回り）・押している間に外へふくらむ px */
export const TUBE = { r: 77.5, w: 8.4, half: 10.4, stepDeg: 24.4, midDeg: -38, bloom: 3 } as const;
/** 弾倉の輪（機銃の円の外） */
export const MAG_RING = { r: 58.2, w: 4 } as const;
/** 撃てる時の金（メニューの「出撃準備」と同じ系統）と、その上の字と影絵の色 */
export const PAD_GOLD = { hi: 0xffdf9a, mid: 0xf4b752, lo: 0xc98528, edge: 0xffeab8, ink: '#1b1206' } as const;
/** 印の大きさ（論理 px。使う大きさで焼く） */
export const ICON_PX: Readonly<Record<string, number>> = { gun: 61, smoke: 43, lookout: 42, douse: 42, identify: 42, swap: 47, auto: 21, zoom: 25, silent: 24, fast: 23, pano: 24, pause: 31, lock: 15 };
/** 盤の中の置き場（真ん中からの y）: 印と語。大きい順に 魚雷・機銃・技能・左の丸 */
export const PAD_COMPOSE = { torpedo: { icon: -11, word: 37 }, gun: { icon: -13, word: 31 }, skill: { icon: -9.5, word: 21.5 }, ring: { icon: -8.5, word: 13 } } as const;
/** 親指の外の知らせ: 機銃の交換の秒（右端の W からの幅・y）・煙幕を断った時の秒（同） */
export const CALL_RELOAD = { dx: 288, y: 520 } as const;
export const CALL_SMOKE_DX = 128;
