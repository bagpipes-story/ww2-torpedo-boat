// 右の押す盤の置き場と当たり（v0.13.20。純粋。tests/hud-pads）: 魚雷は右下の角・その左に機銃（ユーザーの決め v0.6.8）・扇は魚雷の下（v0.5.1）・技能は魚雷の上に縦一列（同）。
// 列は下から詰める＝親指に近い順に 煙幕 → 切替 → 見張り → 消火 → 識別（無い物は段を空けない）。当たりは「その点に一番近い盤が 1 つだけ受ける」＝丸の角や隙間に死んだ所が無い。
import { PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from './hud-dial-config';

export type SkillKind = 'smoke' | 'switch' | 'lookout' | 'douse' | 'identify';
export type PadId = 'torpedo' | 'gun' | 'fan' | SkillKind;
export const SKILL_ORDER: readonly SkillKind[] = ['smoke', 'switch', 'lookout', 'douse', 'identify'];
export interface PadSpot { readonly kind: SkillKind; readonly x: number; readonly y: number }

/** 技能の列（下から）。W は論理幅 */
export function skillSpots(W: number, has: Readonly<Partial<Record<SkillKind, boolean>>>): PadSpot[] {
  return SKILL_ORDER.filter((k) => has[k]).map((kind, i) => ({ kind, x: W - PAD_SKILL.dx, y: PAD_SKILL.y0 - PAD_SKILL.pitch * i }));
}

/** 当たりの半径（魚雷・機銃）と、扇の上端・列の左端 */
export const HIT = { torpedo: 82, gun: 70, fanTop: 637, fanX: 74, columnX: 138 } as const;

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
  for (const s of spots) if (y > s.y - half && y <= s.y + half) return s.kind;
  return null;
}
