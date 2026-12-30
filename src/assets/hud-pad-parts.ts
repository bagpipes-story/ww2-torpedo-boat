// 右の盤と左の丸の絵の部品（v0.13.20。assets/hud-atlas-build が 1 枚の絵に詰める）: 円いガラスの面・金の面（撃てる時の魚雷）・眠っている面・真鍮の魚雷と暗い影絵・発射管の弧・倍率の札・光と角の付いた印。
// 印は使う大きさそのもので焼く（縮めて出すとぼける）。魚雷は assets/hud-pad-torpedo。原点は枠の真ん中・1 単位＝論理 1 px。
import type { HudPart } from './hud-atlas-build';
import { RING_ICONS, disc, ring, type IconDraw, type Pen2D } from './hud-icons';
import { SKILL_ICONS } from './hud-icons-pads';
import { torpedoArt } from './hud-pad-torpedo';
import { GLYPH_FONT } from './hud-glyphs';
import { HUD_WORDS, HUD_WORDS_JA } from '../config/hud-atlas-config';
import { HUD_WORDS_EN } from '../i18n/en/hud-words';
import { pick } from '../i18n/lang';
import { PAD_GUN } from '../config/hud-dial-config';
import { ICON_PX, PAD_GOLD, TUBE } from '../config/hud-pad-config';

const rgb = (hex: number, a = 1): string => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;
/** 印のまわりの余白（影の分） */
const ICON_PAD = 4;

/** 印 1 つに、左上からの光・上の縁の明るい角・下の縁の暗い角・落ちる影を付けて置く（絵の px にそろえる） */
function relief(c: Pen2D, size: number, draw: IconDraw): void {
  const m = c.getTransform();
  const k = m.a;
  const n = Math.ceil((size + ICON_PAD * 2) * k);
  const sheet = (): [HTMLCanvasElement, Pen2D] => {
    const el = document.createElement('canvas');
    el.width = el.height = n;
    return [el, el.getContext('2d')!];
  };
  const [body, g] = sheet();
  g.setTransform((k * size) / 48, 0, 0, (k * size) / 48, n / 2, n / 2);
  g.fillStyle = g.strokeStyle = '#fff';
  g.lineJoin = 'round';
  draw(g);
  /** 絵を (dx, dy) ずらした分だけ残る縁に色を付けて重ねる */
  const [edge, e] = sheet();
  const rim = (d: number, color: string): void => {
    e.globalCompositeOperation = 'copy';
    e.drawImage(body, 0, 0);
    e.globalCompositeOperation = 'destination-out';
    e.drawImage(body, d * 0.8, d);
    e.globalCompositeOperation = 'source-in';
    e.fillStyle = color;
    e.fillRect(0, 0, n, n);
  };
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const light = g.createLinearGradient(n * 0.28, n * 0.1, n * 0.72, n * 0.9);
  light.addColorStop(0, 'rgba(255,255,255,0.2)');
  light.addColorStop(0.45, 'rgba(120,140,150,0)');
  light.addColorStop(1, 'rgba(26,44,62,0.34)');
  g.fillStyle = light;
  g.fillRect(0, 0, n, n);
  rim(-1.1 * k, 'rgba(18,34,50,0.42)');
  g.drawImage(edge, 0, 0);
  rim(0.9 * k, 'rgba(255,255,255,0.7)');
  g.drawImage(edge, 0, 0);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.shadowColor = 'rgba(0,4,12,0.9)';
  c.shadowBlur = 2.4 * k;
  c.shadowOffsetY = 1.3 * k;
  c.drawImage(body, Math.round(m.e - n / 2), Math.round(m.f - n / 2));
  c.restore();
}

/** 落ちる影の付いた円 */
function shadowDisc(c: Pen2D, r: number, fill: string, blur: number): void {
  const k = c.getTransform().a;
  c.save();
  c.shadowColor = 'rgba(0,3,10,0.78)';
  c.shadowBlur = blur * k;
  c.shadowOffsetY = 2 * k;
  c.fillStyle = fill;
  disc(c, 0, 0, r);
  c.restore();
}
/** 盤の面: 黒に近いガラス（上がわずかに明るい）・細い金属の縁・内の溝・左上の細い映り込み。hi・lo は縁の色 */
function pad(r: number, w: number, hi: number, mid: number, lo: number): (c: Pen2D) => void {
  return (c) => {
    shadowDisc(c, r - 0.6, 'rgba(4,9,18,0.9)', 5);
    const g = c.createRadialGradient(-r * 0.2, -r * 0.62, r * 0.08, 0, 0, r);
    g.addColorStop(0, rgb(0x24435f, 0.94));
    g.addColorStop(0.5, rgb(0x0f2136, 0.94));
    g.addColorStop(1, rgb(0x060d19, 0.96));
    c.fillStyle = g;
    disc(c, 0, 0, r - 1.5);
    c.strokeStyle = 'rgba(1,4,9,0.9)';
    ring(c, 0, 0, r - 1.6, w + 2.8);
    const m = c.createLinearGradient(-r * 0.6, -r * 0.8, r * 0.6, r * 0.8);
    m.addColorStop(0, rgb(hi));
    m.addColorStop(0.45, rgb(mid));
    m.addColorStop(1, rgb(lo));
    c.strokeStyle = m;
    ring(c, 0, 0, r - 1.6, w);
    const s = c.createLinearGradient(-r, -r, r * 0.2, -r * 0.1);
    s.addColorStop(0, 'rgba(214,232,240,0)');
    s.addColorStop(0.55, 'rgba(214,232,240,0.26)');
    s.addColorStop(1, 'rgba(214,232,240,0)');
    c.strokeStyle = s;
    ring(c, 0, 0, r - 6.2, 1.5, Math.PI * 1.06, Math.PI * 1.6);
  };
}
/** 眠っている面（消火・識別）: 泡の上でも沈まない無地の濃い面と、細い縁 */
function sleeping(c: Pen2D): void {
  c.fillStyle = 'rgba(6,13,25,0.74)';
  disc(c, 0, 0, 43);
  c.strokeStyle = 'rgba(124,150,172,0.5)';
  ring(c, 0, 0, 42.4, 1.3);
}
/** 撃てる時の金の面（メニューの金のボタンと同じ色） */
function goldFace(c: Pen2D): void {
  const g = c.createLinearGradient(-20, -58, 20, 58);
  g.addColorStop(0, rgb(PAD_GOLD.hi));
  g.addColorStop(0.42, rgb(PAD_GOLD.mid));
  g.addColorStop(1, rgb(PAD_GOLD.lo));
  c.fillStyle = g;
  disc(c, 0, 0, 61.5);
  c.strokeStyle = rgb(PAD_GOLD.edge);
  ring(c, 0, 0, 60.4, 2);
  c.strokeStyle = 'rgba(255,248,224,0.7)';
  ring(c, 0, 0, 57.6, 1.4, Math.PI * 1.04, Math.PI * 1.7);
}
/** 灯った面（色を掛ける。R44 の内側いっぱい） */
function lamp(c: Pen2D): void {
  const g = c.createRadialGradient(0, -8, 4, 0, 0, 42);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.86)');
  g.addColorStop(1, 'rgba(255,255,255,0.68)');
  c.fillStyle = g;
  disc(c, 0, 0, 41.6);
}
/** 発射管 1 本（弧の一切れ。上が外）: kind 0＝ある（金）・1＝空（暗い筒）・2＝白い無地（色と濃さは掛ける） */
function tube(kind: number): (c: Pen2D) => void {
  return (c) => {
    const { r, w, half } = TUBE;
    const cap = (w / 2 / r) * (180 / Math.PI);
    const a = ((half - cap) * Math.PI) / 180;
    const arc = (width: number, style: string | CanvasGradient, dr = 0, inA = 0): void => {
      c.strokeStyle = style;
      c.lineCap = 'round';
      c.lineWidth = width;
      c.beginPath();
      c.arc(0, r, r + dr, -Math.PI / 2 - a + inA, -Math.PI / 2 + a - inA);
      c.stroke();
    };
    if (kind === 2) {
      arc(w, '#fff');
      return;
    }
    arc(w + 4, 'rgba(3,8,16,0.86)');
    if (kind === 1) {
      arc(w - 0.6, 'rgba(118,142,162,0.75)');
      arc(w - 3, 'rgba(8,16,28,0.96)');
      return;
    }
    const g = c.createRadialGradient(0, r, r - w / 2, 0, r, r + w / 2);
    g.addColorStop(0, '#7a4f16');
    g.addColorStop(0.36, '#e2a742');
    g.addColorStop(0.68, '#ffe7ad');
    g.addColorStop(1, '#c08a35');
    arc(w, g);
  };
}
/** 倍率の小さい札（2×・3×）: 金の丸に暗い字 */
function times(n: number, hi: number, lo: number): (c: Pen2D) => void {
  return (c) => {
    shadowDisc(c, 13.4, 'rgba(4,9,18,0.95)', 3);
    const g = c.createLinearGradient(-6, -12, 6, 12);
    g.addColorStop(0, rgb(hi));
    g.addColorStop(1, rgb(lo));
    c.fillStyle = g;
    disc(c, 0, 0, 12);
    dark(c, `${n}×`, 16, 0.4);
  };
}
/** 明るい面の上の字（縁なし・暗い） */
function dark(c: Pen2D, text: string, px: number, y: number, maxW = Infinity): void {
  c.font = `bold ${px}px ${GLYPH_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = PAD_GOLD.ink;
  c.save();
  c.scale(Math.min(1, maxW / c.measureText(text).width), 1);
  c.fillText(text, 0, y + px * 0.04);
  c.restore();
}

/** 部品の一覧（枠は論理 px） */
export function hudPadParts(): HudPart[] {
  const sq = (name: string, s: number, draw: (c: Pen2D) => void): HudPart => ({ name, w: s, h: s, draw });
  const icons = { ...SKILL_ICONS, ...RING_ICONS };
  const out = [
    sq('pad64', 144, pad(64, 2.6, 0xffe3a6, 0xc4913f, 0x5a3d16)), sq('gold64', 128, goldFace),
    sq('pad56', 122, pad(PAD_GUN.r, 1.5, 0x7f96aa, 0x40566c, 0x1c2c3e)), sq('pad44', 102, pad(44, 1.8, 0xa8bfd2, 0x58738c, 0x24364a)),
    sq('sleep44', 90, sleeping), sq('lamp44', 88, lamp),
    sq('pad32', 78, pad(32, 1.7, 0xa8bfd2, 0x58738c, 0x24364a)), sq('pad28', 70, pad(28, 1.6, 0xa8bfd2, 0x58738c, 0x24364a)),
    sq('torpedo', 92, (c) => torpedoArt(c, false)), sq('torpedoDark', 92, (c) => torpedoArt(c, true)),
    { name: 'tubeOn', w: 46, h: 24, draw: tube(0) }, { name: 'tubeOff', w: 46, h: 24, draw: tube(1) }, { name: 'tubeLit', w: 46, h: 24, draw: tube(2) },
    sq('times2', 32, times(2, 0xffd48a, 0xe39a3a)), sq('times3', 32, times(3, 0xfff0b0, 0xf0c04a)),
    { name: 'w-bTorpDark', w: 90, h: 30, draw: (c: Pen2D) => dark(c, pick(HUD_WORDS_JA, HUD_WORDS_EN).bTorp, HUD_WORDS.bTorp[0], 0, HUD_WORDS.bTorp[2]) },
  ];
  for (const [name, draw] of Object.entries(icons)) out.push(sq(`i-${name}`, ICON_PX[name]! + ICON_PAD * 2, (c) => relief(c, ICON_PX[name]!, draw)));
  return out;
}
