// 殴り込みの編成の画面の絵（v0.13.11）: 敵の艦・味方の艦と艇を図の大きさに 1 回だけ縮めた物（戦闘の絵そのもの）・方針の印 5 つ・海の上の暗がり・作戦図の線。
// 縮めた絵と印は絵の列（assets/store-art-queue）の仕事＝1 コマに 1 つ。線の絵だけは 1 枚の Canvas を使い回し、面・方針・隊の数を替えた時に 1 回描き直す（毎フレームは描かない）。
// 鍵は tex-store- の仲間＝画面を出る時に dropStoreTextures が消す。
import type Phaser from 'phaser';
import { allyTierTextureKey } from '../config/ally-tier-art-config';
import { boatTextureKey } from '../config/game-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import { RAID_MENU_BERTH, RAID_MENU_DOCTRINE, RAID_MENU_LINE, RAID_MENU_WAVES, raidMenuDockShipK, raidMenuFieldRect, raidMenuShipK } from '../config/raid-menu-config';
import { getRaidRules } from '../config/raid-data';
import { shipArtKey } from '../config/ship-art-config';
import type { RaidTierId } from '../core/raid-refit';
import type { FleetPlan, LaneCurve } from '../ui/raid-menu-plan';
import { raidWaveBadges } from '../ui/raid-menu-waves';
import { generateDestroyerTexture } from './destroyer-art';
import { storeKey, storePiece, storeTogether, type StoreArtPiece } from './store-art-queue';
import { ALLY_TINT, PATH_ART_K, SHIP_LOOK, SHIP_PAD, layDown, shipWait, source, tierPiece, tierSize } from './store-path-paint';
import { glow, rgba } from './store-pen';

type Ctx = CanvasRenderingContext2D;

/** 敵の艦の絵（艦首は左・四方に SHIP_PAD）。戦闘の絵が無ければ同じ描き方で先に作る（戦闘の始めと同じ鍵・同じ寸法） */
export function enemyPiece(scene: Phaser.Scene, data: GameData, enemyId: string, W: number): StoreArtPiece {
  const r = getEnemyRecord(data, enemyId);
  const k = raidMenuShipK(W);
  const len = r.length_m * k;
  const beam = r.beam_m * k;
  const key = shipArtKey(enemyId);
  const sprite = data.hitRateModel.world.sprite_scale;
  const p = storePiece(scene, `rm-ship-${enemyId}`, len + 2 * SHIP_PAD, beam + 2 * SHIP_PAD, PATH_ART_K, (c) => [() => layDown(c, source(scene, key), len, beam, PATH_ART_K, null)]);
  return { ...p, wait: shipWait(scene, key, () => generateDestroyerTexture(scene, { lengthUnits: r.length_m * sprite, beamUnits: r.beam_m * sprite }, key)) };
}
/** ドックの札の友軍艦（どの級も同じ縮尺＝改装で大きくなるのが見える） */
export function dockShipPiece(scene: Phaser.Scene, data: GameData, t: RaidTierId, W: number): StoreArtPiece {
  const { lengthM, beamM } = tierSize(data, t);
  const k = raidMenuDockShipK(W);
  const p = storePiece(scene, `rm-ally-${t}`, lengthM * k + 2 * SHIP_PAD, beamM * k + 2 * SHIP_PAD, PATH_ART_K, (c) => [() => layDown(c, source(scene, allyTierTextureKey(t)), lengthM * k, beamM * k, PATH_ART_K, null, SHIP_LOOK.path)]);
  return { ...p, wait: tierPiece(scene, data, t).wait };
}
/** 魚雷艇 1 隻（艇首は左。隊の札と、線の上を走る艇） */
export function menuBoatPiece(scene: Phaser.Scene, data: GameData): StoreArtPiece {
  const len = RAID_MENU_BERTH.boatLen;
  const key = boatTextureKey(getRaidRules(data).player.boatId);
  const src = source(scene, key);
  const beam = (len * src.width) / src.height;
  return { ...storePiece(scene, 'rm-pt', len + 2 * SHIP_PAD, beam + 2 * SHIP_PAD, PATH_ART_K, (c) => [() => layDown(c, src, len, beam, PATH_ART_K, ALLY_TINT)]), wait: shipWait(scene, key, () => undefined) };
}

// ---- 暗がり（1 枚を画面に伸ばす） ----
const SCRIM_W = 396;
const SCRIM_H = 180;
export function scrimPiece(scene: Phaser.Scene): StoreArtPiece {
  return storePiece(scene, 'rm-scrim', SCRIM_W, SCRIM_H, 1, (c) => [() => {
    const fill = (g: CanvasGradient, stops: readonly (readonly [number, number])[]): void => {
      for (const [t, a] of stops) g.addColorStop(t, `rgba(3,7,14,${a})`);
      c.fillStyle = g;
      c.fillRect(0, 0, SCRIM_W, SCRIM_H);
    };
    fill(c.createLinearGradient(0, 0, SCRIM_W * 0.42, 0), [[0, 0.86], [0.55, 0.62], [1, 0]]); // 左の列
    fill(c.createLinearGradient(0, 0, 0, SCRIM_H * 0.2), [[0, 0.8], [0.6, 0.42], [1, 0]]); // 上の段
    fill(c.createLinearGradient(0, SCRIM_H * 0.46, 0, SCRIM_H * 0.62), [[0, 0], [1, 0.84]]); // 味方の段から下
    glow(c, SCRIM_W * 0.68, SCRIM_H * 0.28, SCRIM_W * 0.34, 0x4d7ab4, 0.1, SCRIM_H * 0.26); // 艦隊の所の月明かり
  }]);
}

// ---- 煙の筋（波状攻撃の 1 列目が斜めに離れながら引く。長さに合わせて縮め、傾けて使う） ----
const [SMOKE_W, SMOKE_H] = [280, 56] as const;
/** 横に連なる煙の玉（x0〜x1。下の列は暗い影・上の列は月明かり。玉は芯まで詰まった形＝切れ目の無い筋に見える。揺れは番号から＝乱数なし） */
function smokeBank(c: Ctx, x0: number, x1: number, y: number, r: number, n: number, a: number): void {
  const wob = (i: number, k: number): number => Math.sin(i * k + k * 3.1);
  for (const [dy, col, s, al] of [[0.42, 0x3f5268, 0.95, 0.9], [0.05, 0x8fa3b6, 1, 0.85], [-0.34, 0xdfe9f2, 0.66, 0.8]] as const) {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const end = Math.min(1, 0.45 + 4 * Math.min(t, 1 - t));
      const q = r * s * (0.9 + 0.16 * wob(i, 3.9)) * end;
      const x = x0 + (x1 - x0) * t + wob(i, 2.3) * r * 0.2;
      const py = y + (dy + wob(i, 1.7) * 0.16) * r;
      const g = c.createRadialGradient(x, py, 0, x, py, q);
      for (const [at, k] of [[0, 1], [0.45, 0.72], [0.78, 0.24], [1, 0]] as const) g.addColorStop(at, rgba(col, a * al * k));
      c.fillStyle = g;
      c.fillRect(x - q, py - q, 2 * q, 2 * q);
    }
  }
}
export function smokePiece(scene: Phaser.Scene): StoreArtPiece {
  return storePiece(scene, 'rm-smoke', SMOKE_W, SMOKE_H, PATH_ART_K, (c) => [() => smokeBank(c, 16, SMOKE_W - 16, SMOKE_H / 2, 19, 19, 0.6)]);
}

/** 敵の印の色（戦闘の艦の素材の色から: 舷・甲板・影・縁・砲塔・艦橋）と、砲塔の点 [中心から艦尾への割合, 砲身の向き（1 は艦首）] */
const GLYPH_ENEMY = { lit: 0xa34644, deck: 0x74292f, dark: 0x42151c, rim: 0xe87c6a, gun: 0xf4b4a0, house: 0xc97464, guns: [[-0.27, 1], [-0.13, 1], [0.24, -1], [0.38, -1]] } as const;
// ---- 方針の印（敵は赤い船の形・味方の矢は青・陽動は琥珀） ----
const { glyphW: GW, glyphH: GH } = RAID_MENU_DOCTRINE;
/** 船の形（艦首は左） */
const hullPath = (c: Ctx, x: number, y: number, l: number, b: number): void => {
  c.beginPath();
  c.moveTo(x - l / 2, y);
  c.quadraticCurveTo(x - l * 0.28, y - b / 2, x, y - b / 2);
  c.lineTo(x + l * 0.42, y - b / 2);
  c.quadraticCurveTo(x + l / 2, y, x + l * 0.42, y + b / 2);
  c.lineTo(x, y + b / 2);
  c.quadraticCurveTo(x - l * 0.28, y + b / 2, x - l / 2, y);
};
/** 敵の艦の小さな印（上の図の艦と同じ見せ方: 暗い深紅の甲板・明るい縁・一番明るい砲塔。印の大きさで読めるように砲塔は点で） */
function enemyGlyph(c: Ctx, x: number, y: number, l: number, b: number): void {
  const E = GLYPH_ENEMY;
  c.fillStyle = 'rgba(0,3,8,0.55)';
  hullPath(c, x + 1, y + 1.6, l, b);
  c.fill();
  const g = c.createLinearGradient(0, y - b / 2, 0, y + b / 2);
  g.addColorStop(0, rgba(E.lit, 1));
  g.addColorStop(0.5, rgba(E.deck, 1));
  g.addColorStop(1, rgba(E.dark, 1));
  c.fillStyle = g;
  hullPath(c, x, y, l, b);
  c.fill();
  c.strokeStyle = rgba(E.rim, 1);
  c.lineWidth = 1.1;
  c.lineJoin = 'round';
  c.stroke();
  c.lineCap = 'butt';
  for (const [t, dir] of E.guns) {
    const gx = x + t * l;
    c.strokeStyle = rgba(E.gun, 0.95);
    c.lineWidth = 0.9;
    for (const s of [-0.75, 0.75]) {
      c.beginPath();
      c.moveTo(gx, y + s);
      c.lineTo(gx - dir * 5.2, y + s);
      c.stroke();
    }
    c.fillStyle = rgba(E.gun, 1);
    c.beginPath();
    c.arc(gx, y, 1.9, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = rgba(E.house, 1);
  c.fillRect(x - 0.02 * l, y - 1.7, 0.17 * l, 3.4);
}
/** 矢（点の並びを滑らかにつなぎ、終わりに矢じり） */
function arrow(c: Ctx, p: readonly (readonly [number, number])[], color: number, w = 3): void {
  c.strokeStyle = c.fillStyle = rgba(color, 1);
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(p[0]![0], p[0]![1]);
  if (p.length === 2) c.lineTo(p[1]![0], p[1]![1]);
  else if (p.length === 3) c.quadraticCurveTo(p[1]![0], p[1]![1], p[2]![0], p[2]![1]);
  else c.bezierCurveTo(p[1]![0], p[1]![1], p[2]![0], p[2]![1], p[3]![0], p[3]![1]);
  c.stroke();
  const [ex, ey] = p[p.length - 1]!;
  const [bx, by] = p[p.length - 2]!;
  head(c, ex, ey, Math.atan2(ey - by, ex - bx), 7.5);
}
function head(c: Ctx, x: number, y: number, a: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.beginPath();
  c.moveTo(s, 0);
  c.lineTo(-s * 0.55, -s * 0.72);
  c.lineTo(-s * 0.2, 0);
  c.lineTo(-s * 0.55, s * 0.72);
  c.closePath();
  c.fill();
  c.restore();
}
const L = RAID_MENU_LINE;
/** 敵の船の形の高さ（波状攻撃だけ上へ寄せ、下に煙と波を置く） */
const GLYPH_HULL_Y = [23, 23, 23, 10, 23] as const;
const GLYPH: readonly ((c: Ctx) => void)[] = [
  (c) => { for (const x of [21, 37, 53]) arrow(c, [[x + (x - 37) * 0.25, 52], [x, 35]], L.lane); },
  (c) => { arrow(c, [[20, 52], [8, 44], [9, 32]], L.decoy); arrow(c, [[46, 52], [78, 46], [70, 4], [45, 9]], L.lane); },
  (c) => { arrow(c, [[28, 52], [31, 36]], L.lane); arrow(c, [[48, 52], [80, 46], [70, 4], [45, 9]], L.lane); },
  (c) => {
    // 味方の側に前後に並ぶ波（矢じりの列）と、その前に並ぶ斜めの煙の筋
    c.fillStyle = rgba(L.lane, 1);
    for (const [y, a] of [[37, 1], [49, 0.62]] as const) {
      c.globalAlpha = a;
      for (const x of [20, 37, 54]) head(c, x, y, -Math.PI / 2, 7);
    }
    c.globalAlpha = 1;
    for (const x of [17, 37, 57]) {
      c.save();
      c.translate(x, 24);
      c.rotate(0.46);
      smokeBank(c, -11, 11, 0, 5, 5, 1);
      c.restore();
    }
  },
  (c) => {
    c.setLineDash([4, 5]);
    c.strokeStyle = rgba(L.lane, 0.9);
    c.lineWidth = 2.6;
    c.beginPath();
    c.ellipse(37, 23, 32, 19, 0, 0.5, Math.PI * 2 - 0.35);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = rgba(L.lane, 1);
    head(c, 66.5, 15.5, 1.15, 7);
  },
];
/** 方針の印（番号は core/raid-data の RAID_DOCTRINE_IDS の並び） */
export const doctrineRef = (d: number): StoreArtPiece => ({ key: storeKey(`rm-doc-${d}`), jobs: [] });
export function doctrinePieces(scene: Phaser.Scene): StoreArtPiece[] {
  return storeTogether(GLYPH.map((paint, d) => storePiece(scene, `rm-doc-${d}`, GW, GH, PATH_ART_K, (c) => [() => {
    enemyGlyph(c, 37, GLYPH_HULL_Y[d]!, 42, 11);
    paint(c);
  }])));
}

// ---- 作戦図の線 ----
/** 線の絵の画素（1 論理 px の数。大きい絵なので 2 まで） */
const PLAN_K = Math.min(2, PATH_ART_K);
export const PLAN_KEY = storeKey('rm-plan');
/** 図の絵の箱（画面の座標。線は艦隊の右の外へも回る） */
export function planBox(W: number): { x: number; y: number; w: number; h: number } {
  const f = raidMenuFieldRect(W);
  return { x: f.x, y: f.y, w: W - f.x, h: f.h };
}
/** 旗艦の印と攻め方の線を 1 枚に描く（前の絵は消して描き直す） */
export function paintPlan(scene: Phaser.Scene, W: number, plan: FleetPlan, curves: readonly LaneCurve[]): void {
  const b = planBox(W);
  const tx = scene.textures;
  const tex = (tx.exists(PLAN_KEY) ? tx.get(PLAN_KEY) : tx.createCanvas(PLAN_KEY, Math.ceil(b.w * PLAN_K), Math.ceil(b.h * PLAN_K))) as Phaser.Textures.CanvasTexture | null;
  if (!tex) return;
  const c = tex.context;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, tex.width, tex.height);
  c.setTransform(PLAN_K, 0, 0, PLAN_K, -b.x * PLAN_K, -b.y * PLAN_K);
  bracket(c, plan.fx, plan.fy, plan.ships[0]!.len / 2 + 9, plan.ships[0]!.beam / 2 + 11);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const { lane, p, turn } of curves) {
    const color = lane.role === 'decoy' ? L.decoy : L.lane;
    const trace = (): void => {
      c.beginPath();
      c.moveTo(p[0][0], p[0][1]);
      c.bezierCurveTo(p[1][0], p[1][1], p[2][0], p[2][1], p[3][0], p[3][1]);
      if (turn) c.bezierCurveTo(turn[1][0], turn[1][1], turn[2][0], turn[2][1], turn[3][0], turn[3][1]);
    };
    c.strokeStyle = rgba(color, 0.13);
    c.lineWidth = 9;
    trace();
    c.stroke();
    c.strokeStyle = rgba(color, 0.78);
    c.lineWidth = 2.6;
    c.setLineDash(lane.role === 'stealth' ? [3, 8] : [11, 7]);
    trace();
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = rgba(color, 1);
    const [ex, ey] = p[3];
    const q = turn ?? p;
    head(c, q[3][0], q[3][1], Math.atan2(q[3][1] - q[2][1], q[3][0] - q[2][0]), turn ? 8 : 10);
    if (lane.role === 'decoy') continue;
    // 撃つ魚雷の筋（旗艦へ）
    c.strokeStyle = rgba(0xe8f3ff, 0.5);
    c.lineWidth = 1.5;
    c.setLineDash([2, 5]);
    c.beginPath();
    c.moveTo(ex + (plan.fx - ex) * 0.1, ey + (plan.fy - ey) * 0.22);
    c.lineTo(ex + (plan.fx - ex) * 0.72, ey + (plan.fy - ey) * 0.78);
    c.stroke();
    c.setLineDash([]);
  }
  // 波の番号の地（字は ui/raid-menu-chart）と、番号から列の端までの細い線＝どの艇が同じ波か
  c.fillStyle = rgba(L.lane, 1);
  c.strokeStyle = rgba(L.lane, 0.34);
  c.lineWidth = 1.5;
  for (const g of raidWaveBadges(curves)) {
    c.beginPath();
    c.moveTo(g.x, g.y);
    c.lineTo(g.x1, g.y);
    c.stroke();
    c.beginPath();
    c.arc(g.x, g.y, RAID_MENU_WAVES.badgeR, 0, Math.PI * 2);
    c.fill();
  }
  tex.refresh();
}
/** 金の四隅（旗艦） */
function bracket(c: Ctx, x: number, y: number, hw: number, hh: number): void {
  c.strokeStyle = rgba(L.flag, 0.95);
  c.lineWidth = 2.4;
  c.lineCap = 'butt';
  c.lineJoin = 'miter';
  c.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    c.moveTo(x + sx * hw, y + sy * (hh - 10));
    c.lineTo(x + sx * hw, y + sy * hh);
    c.lineTo(x + sx * (hw - 14), y + sy * hh);
  }
  c.stroke();
}
