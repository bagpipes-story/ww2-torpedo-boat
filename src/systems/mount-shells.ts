// 砲座からの射撃の絵の口（v0.10.1 IP1。ユーザーの実機の感想 2026-12-04「各艦艇機銃や砲撃の射出元が艦の中心から全部出ているため不自然です。」）: 船体の絵（Image）の鍵と大きさから
// 砲座の表（core/gun-mounts。形ごとの組は config/gun-mount-art-config）を作る口と、弾の絵を世界の弾に合わせる口（砲口からのずれは core/shell-muzzles。見えるか・位置・向き・
// 砲が変わった枠だけ絵を替える）。どの砲の絵（敵の艦の砲・卯月・米PT と S ボート・艇の砲・大発・殴り込み）もここを通す。世界は読むだけ・乱数を引かない。
// §7: 表とずれの配列は作る時に 1 回。毎フレームは位置と向きを書くだけ（out は呼ぶ側の 1 個）。
import type Phaser from 'phaser';
import { BOAT_ART_KIND_BY_ID } from '../config/boat-art-config';
import { TEXTURE_KEYS, boatTextureKey } from '../config/game-config';
import { GUN_MOUNT_GROUPS, type GunMountKind } from '../config/gun-mount-art-config';
import { PT_BOAT_TEXTURE_KEY } from '../config/pt-config';
import { SBOAT_TEXTURE_KEY } from '../config/pt-look-data';
import { TRACER_BRIGHT, TRACER_DIM } from '../config/fire-art-config';
import { SHIP_ART_KIND_BY_KEY } from '../config/ship-art-config';
import { GunMounts, buildGunMountTable, type MountPoint, type MountPose } from '../core/gun-mounts';
import type { ShellMuzzles } from '../core/shell-muzzles';
import type { ShellState } from '../core/shells';

/** 船体の絵の読む所（Phaser の Image がそのまま満たす）: 鍵と、表示の幅（＝絵の船幅 B）と高さ（＝絵の長さ L。艦首が上の絵） */
export interface HullSprite {
  readonly texture: { readonly key: string };
  readonly displayWidth: number;
  readonly displayHeight: number;
}

/** 艇の絵の鍵の頭（boatTextureKey の id の前） */
const BOAT_KEY_PREFIX = boatTextureKey('');

/** 絵の鍵 → 砲座の表の形（艦の形の表・艇の id・米PT・S ボート・大発。どれでもない鍵は null） */
export function gunMountKindOf(key: string | undefined): GunMountKind | null {
  if (typeof key !== 'string') return null;
  const ship = SHIP_ART_KIND_BY_KEY[key];
  if (ship !== undefined) return ship;
  if (key === PT_BOAT_TEXTURE_KEY) return 'elco80';
  if (key === SBOAT_TEXTURE_KEY) return 'sboat';
  if (key === TEXTURE_KEYS.barge) return 'barge';
  if (key.startsWith(BOAT_KEY_PREFIX)) return BOAT_ART_KIND_BY_ID[key.slice(BOAT_KEY_PREFIX.length)] ?? null;
  return null;
}

/**
 * 船体の絵の砲座（絵の鍵の形の表 × 絵の大きさ × 砲の id の並び＝gunIndex の順）。shooters は同じ絵の撃ち手の数（撃ち手ごとに回す番）。
 * 表の無い鍵・大きさの読めない絵（tests の偽物）は null＝今のまま船体の中心から
 */
export function gunMountsForSprite(sprite: HullSprite, guns: readonly { readonly id: string }[], shooters = 1): GunMounts | null {
  const kind = gunMountKindOf(sprite.texture.key);
  const L = sprite.displayHeight;
  const B = sprite.displayWidth;
  if (kind === null || !(L > 0 && B > 0)) return null;
  return new GunMounts(buildGunMountTable(GUN_MOUNT_GROUPS[kind], guns.map((g) => g.id), L, B), shooters);
}

/** 曳光弾の束に強弱をつける（v0.13.16。作った後に 1 回）: 3 発に 1 発を太く明るく、ほかを細く＝撃ち続ける火線に拍子が出る */
export function dressTracers(imgs: readonly Phaser.GameObjects.Image[]): void {
  for (let i = 0; i < imgs.length; i++) {
    const im = imgs[i]!;
    if (i % 3 === 0) im.setScale(im.scaleX * TRACER_BRIGHT[0], im.scaleY * TRACER_BRIGHT[1]);
    else im.setScale(im.scaleX * TRACER_DIM[0], im.scaleY * TRACER_DIM[1]).setAlpha(TRACER_DIM[2]);
  }
}

/** 枠の砲が変わった時に絵を替える口（主砲は点・ほかは曳光弾など。呼ぶ側が 1 つだけ作る） */
export type ShellRetexture = (img: Phaser.GameObjects.Image, gunIndex: number) => void;

/**
 * 弾の絵を世界の弾に合わせる（毎フレーム）: 飛んでいない枠は隠し、飛んでいる枠は砲口からのずれ込みの位置と向き（m.draw）。口の無い弾は pose があれば撃ち手 shooter の砲座を当てる。
 * gunOf と retex があれば、枠の砲が変わった時だけ絵を替える（gunOf は枠ごとの今の砲。−1 は未設定）
 */
export function syncShellSprites(
  shells: readonly ShellState[],
  sprites: readonly Phaser.GameObjects.Image[],
  m: ShellMuzzles,
  shooter: number,
  pose: MountPose | null,
  out: MountPoint,
  gunOf: Int8Array | null = null,
  retex: ShellRetexture | null = null,
): void {
  for (let i = 0; i < shells.length; i++) {
    const s = shells[i]!;
    const img = sprites[i]!;
    if (!s.active) {
      if (img.visible) img.setVisible(false);
      continue;
    }
    if (gunOf !== null && retex !== null && gunOf[i] !== s.gunIndex) {
      gunOf[i] = s.gunIndex;
      retex(img, s.gunIndex);
    }
    if (!img.visible) img.setVisible(true);
    const ang = m.draw(out, i, s, shooter, pose);
    img.setPosition(out.x, out.y).setAngle(ang);
  }
}
