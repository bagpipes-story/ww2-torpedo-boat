// HUD の 1 枚の絵を焼く所（v0.13.20。Phaser に依らない＝見本の頁でも同じ絵を大きく見られる）: 部品（assets/hud-atlas-parts）・印（hud-icons・hud-icons-signs）・数字と短い語（hud-glyphs）を棚に詰める。
// 1 枚にまとめる訳: iPhone の描き方は絵が替わるたびに描画が 1 回増える（autoMobilePipeline）。1 枚なら HUD の面・印・数字が何個あっても 1 回で済む。
import { HUD_ATLAS_GAP, HUD_ATLAS_W } from '../config/hud-atlas-config';
import type { IconDraw, Pen2D } from './hud-icons';
import { smoke } from './hud-icons-pads';
import { SIGN_ICONS } from './hud-icons-signs';
import { hudPadParts } from './hud-pad-parts';
import { hudParts } from './hud-atlas-parts';
import { hudGlyphs } from './hud-glyphs';
import { silhouetteParts } from './hud-silhouettes';
import { hudStampParts } from './hud-atlas-stamps';

/** 1 つの絵の枠: 論理 px の大きさと、絵の上の 0〜1 の座標 */
export interface HudFrame { readonly w: number; readonly h: number; readonly u0: number; readonly v0: number; readonly u1: number; readonly v1: number }
/** 焼く 1 つ: 枠（論理 px）と描き方（原点は枠の真ん中・1 単位＝論理 1 px） */
export interface HudPart { readonly name: string; readonly w: number; readonly h: number; readonly draw: (c: Pen2D) => void }
export interface HudAtlas { readonly canvas: HTMLCanvasElement; readonly frames: ReadonlyMap<string, HudFrame> }

/** 印の升目（論理 px）。48 の升目の絵を、陰の分だけ広い枠に焼く */
const ICON_BOX = 54;

/** 白い形に左上からの光と下の濃い陰を付けて置く */
function shaded(c: Pen2D, draw: IconDraw, k: number): void {
  const t = document.createElement('canvas');
  t.width = t.height = Math.ceil(ICON_BOX * k);
  const g = t.getContext('2d')!;
  g.translate(t.width / 2, t.height / 2);
  g.scale(k, k);
  g.fillStyle = g.strokeStyle = '#fff';
  draw(g);
  g.globalCompositeOperation = 'source-atop';
  const s = g.createLinearGradient(-14, -22, 14, 22);
  s.addColorStop(0, '#ffffff');
  s.addColorStop(0.55, '#e9eee9');
  s.addColorStop(1, '#a9b6bb');
  g.fillStyle = s;
  g.fillRect(-ICON_BOX, -ICON_BOX, ICON_BOX * 2, ICON_BOX * 2);
  c.save();
  c.shadowColor = 'rgba(0,4,12,0.95)';
  c.shadowBlur = 2.2 * k;
  c.shadowOffsetY = 1.1 * k;
  c.drawImage(t, -ICON_BOX / 2, -ICON_BOX / 2, ICON_BOX, ICON_BOX);
  c.restore();
}

function iconParts(k: number): HudPart[] {
  const out: HudPart[] = [];
  for (const [name, draw] of [['smoke', smoke] as const, ...Object.entries(SIGN_ICONS)]) out.push({ name, w: ICON_BOX, h: ICON_BOX, draw: (c) => shaded(c, draw, k) });
  return out;
}

/** 続けて焼く部品の数（1 回の仕事が数 ms に収まるように） */
const STEP_PARTS = 6;

/** 焼く（1 回の next で部品を STEP_PARTS 個）。k は論理 1 px あたりの絵の px（game-config の RENDER_SCALE）、en は英語の語 */
export function* hudAtlasWork(k: number, en: boolean): Generator<void, HudAtlas> {
  const parts = [...hudParts(), ...silhouetteParts(), ...hudPadParts(en), ...iconParts(k), ...hudGlyphs(en), ...hudStampParts()].sort((a, b) => b.h - a.h);
  const spots: { p: HudPart; x: number; y: number; w: number; h: number }[] = [];
  let x = HUD_ATLAS_GAP;
  let y = HUD_ATLAS_GAP;
  let row = 0;
  for (const p of parts) {
    const w = Math.ceil(p.w * k);
    const h = Math.ceil(p.h * k);
    if (x + w + HUD_ATLAS_GAP > HUD_ATLAS_W) {
      x = HUD_ATLAS_GAP;
      y += row + HUD_ATLAS_GAP;
      row = 0;
    }
    spots.push({ p, x, y, w, h });
    x += w + HUD_ATLAS_GAP;
    row = Math.max(row, h);
  }
  const canvas = document.createElement('canvas');
  canvas.width = HUD_ATLAS_W;
  canvas.height = Math.ceil((y + row + HUD_ATLAS_GAP) / 4) * 4;
  const c = canvas.getContext('2d')!;
  const frames = new Map<string, HudFrame>();
  let n = 0;
  for (const s of spots) {
    if (++n % STEP_PARTS === 0) yield;
    c.save();
    c.beginPath();
    c.rect(s.x, s.y, s.w, s.h);
    c.clip();
    c.translate(s.x + s.w / 2, s.y + s.h / 2);
    c.scale(k, k);
    s.p.draw(c);
    c.restore();
    frames.set(s.p.name, { w: s.w / k, h: s.h / k, u0: s.x / canvas.width, v0: s.y / canvas.height, u1: (s.x + s.w) / canvas.width, v1: (s.y + s.h) / canvas.height });
  }
  return { canvas, frames };
}

/** 一度に焼く */
export function buildHudAtlas(k: number, en: boolean): HudAtlas {
  const g = hudAtlasWork(k, en);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
