// 殴り込みのタブの小さい絵（v0.13.8）: 改装の道の札の地 3 種（出撃する艦の青・次の改装の暖色・ほか）・強化の札の地 3 種と印の足もとの暗がり（v0.13.9）・印（済・錠・矢印・見せている艦級の ▲・にじみ）と、画面の縮尺に縮めた艦と魚雷艇。
// 艦と艇は殴り込みの戦闘の絵そのもの（assets/ally-tier-art・Elco 80）を、ドックと札の大きさに 1 回だけ縮めて下に影を敷く（大きい絵のまま並べると細部が割れる・影は柔らかく）。艦首は左。
// どれも assets/store-art-queue の仕事（1 コマに 1 つ）。ストアを出る時に dropStoreTextures が消す。
import type Phaser from 'phaser';
import { allyTierTextureKey } from '../config/ally-tier-art-config';
import { RENDER_SCALE, boatTextureKey } from '../config/game-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import { raidTierRecordId } from '../config/raid-class-upgrades';
import { getRaidRules } from '../config/raid-data';
import { PORT_BAR, PORT_BERTH, PORT_PATH, portGeo, portPathRect, portPathShipK } from '../config/store-port-config';
import type { RaidTierId } from '../core/raid-refit';
import { ensureAllyTierTextures } from './ally-tier-art';
import { lateRelief, reliefReady, stepReliefOf } from './relief-queue';
import { storeKey, storePiece, storeTogether, type StoreArtPiece } from './store-art-queue';
import { glow, rgba } from './store-pen';

/** 形のある絵の細かさ（1 論理 px の画素） */
export const PATH_ART_K = Math.max(1, RENDER_SCALE);
/** 影の余白（論理 px。艦と艇の絵の四方） */
export const SHIP_PAD = 14;
const SHADE = { blur: 9, dx: 2, dy: 6, a: 0.8 } as const;
/** 艇の青（味方の色を掛ける） */
export const ALLY_TINT = 0x9ad0ff;

/** 印（白。使う所で色を付ける）と札の地の鍵の名 */
export const PATH_MARK = {
  check: { w: 20, h: 18 },
  lock: { w: 18, h: 20 },
  arrow: { w: 20, h: 26 },
  notch: { w: 26, h: 14 },
  glow: { w: 128, h: 64 },
} as const;
export type PathMark = keyof typeof PATH_MARK;
export type PathPlate = 'on' | 'next' | 'off';
const PLATE: Readonly<Record<PathPlate, readonly [top: string, glow: number, a: number]>> = { on: ['#143a58', 0x4d9ae0, 0.24], next: ['#33291a', 0xffb765, 0.24], off: ['#0d1a28', 0xffb765, 0.05] };

/** 強化の札の地（選んだか交換できる札は暖色・まだの艦級は暗い）の上の色と、印の足もとの暗がり（値の行の地） */
export type CardPlate = 'warm' | 'cool' | 'lock' | 'fade';
const CARD_TOP: Readonly<Record<Exclude<CardPlate, 'fade'>, string>> = { warm: '#2c2a2b', cool: '#13202f', lock: '#0c141f' };
const CARD_FADE: readonly (readonly [at: number, a: number])[] = [[0, 0], [0.55, 0.78], [1, 0.94]];

const MARK_PAINT: Readonly<Record<PathMark, (c: CanvasRenderingContext2D, w: number, h: number) => void>> = {
  check: (c, w, h) => {
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(w / 2 - 6, h / 2);
    c.lineTo(w / 2 - 1.5, h / 2 + 4.5);
    c.lineTo(w / 2 + 6, h / 2 - 4.8);
    c.stroke();
  },
  lock: (c, w, h) => {
    c.fillRect(w / 2 - 7, h / 2 - 1, 14, 10);
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(w / 2, h / 2 - 2, 4.6, Math.PI, 0);
    c.stroke();
  },
  arrow: (c, w, h) => tri(c, [[w / 2 - 7.7, h / 2 - 11], [w / 2 + 7.7, h / 2], [w / 2 - 7.7, h / 2 + 11]]),
  notch: (c, w, h) => tri(c, [[w / 2 - PORT_PATH.notchW / 2, h - 1], [w / 2, h - 1 - PORT_PATH.notchH], [w / 2 + PORT_PATH.notchW / 2, h - 1]]),
  glow: (c, w, h) => glow(c, w / 2, h / 2, w / 2, 0xffffff, 1, h / 2),
};
function tri(c: CanvasRenderingContext2D, p: readonly (readonly [number, number])[]): void {
  c.beginPath();
  p.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.closePath();
  c.fill();
}

/** 印と札の地を待つだけの口（描く仕事は pathPieces を頼んだ所が 1 回だけ積む） */
export const markRef = (id: PathMark): StoreArtPiece => ({ key: storeKey(`mark-${id}`), jobs: [] });
export const plateRef = (id: PathPlate): StoreArtPiece => ({ key: storeKey(`path-${id}`), jobs: [] });
export const cardRef = (id: CardPlate): StoreArtPiece => ({ key: storeKey(`card-${id}`), jobs: [] });
/** 印 5 つと、改装の道と強化の札の地（1 つの仕事） */
export function pathPieces(scene: Phaser.Scene, W: number): StoreArtPiece[] {
  const r = portPathRect(0, W);
  const marks = (Object.keys(PATH_MARK) as PathMark[]).map((id) => {
    const { w, h } = PATH_MARK[id];
    return storePiece(scene, `mark-${id}`, w, h, id === 'glow' ? 1 : PATH_ART_K, (c) => [() => {
      c.fillStyle = c.strokeStyle = '#ffffff';
      MARK_PAINT[id](c, w, h);
    }]);
  });
  const plates = (Object.keys(PLATE) as PathPlate[]).map((id) => {
    const [top, color, a] = PLATE[id];
    return storePiece(scene, `path-${id}`, r.w, r.h, 1, (c) => [() => {
      const g = c.createLinearGradient(0, 0, 0, r.h);
      g.addColorStop(0, top);
      g.addColorStop(1, '#060d17');
      c.globalAlpha = 0.95;
      c.fillStyle = g;
      c.fillRect(0, 0, r.w, r.h);
      c.globalAlpha = 1;
      glow(c, r.w / 2, PORT_PATH.shipDy, r.w * 0.6, color, a, 60);
    }]);
  });
  // 上から下への色だけ＝細い絵を伸ばす
  const strip = (id: CardPlate, h: number, stops: readonly (readonly [number, string])[]): StoreArtPiece => storePiece(scene, `card-${id}`, 8, h, 1, (c) => [() => {
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [t, color] of stops) g.addColorStop(t, color);
    c.fillStyle = g;
    c.fillRect(0, 0, 8, h);
  }]);
  const cards = (Object.keys(CARD_TOP) as (keyof typeof CARD_TOP)[]).map((id) => strip(id, PORT_BAR.h, [[0, CARD_TOP[id]], [1, '#050b14']]));
  const fade = strip('fade', PORT_BAR.clipDy - PORT_BAR.fadeDy, CARD_FADE.map(([t, a]) => [t, `rgba(4,9,17,${a})`] as const));
  return storeTogether([...marks, ...plates, ...cards, fade]);
}

/**
 * 画面の図の中の艦と艇の見せ方（夜の海の暗い甲板のままだと札の上で沈む）: 同じ色のまま明るさを足す割合（自分を screen で重ねる濃さ）・色を抜く割合・下へ落とす影・船体の後ろに敷く [にじみ, 色]
 * （広い光 → 細い明るい縁）。menu＝敵の艦と艇・dock＝渠の中（灯りの下なので少し明るく、縁は細く）・path＝改装の道と編成の札（暗い札に短い艦）・later＝まだ届いていない艦級（青灰に色を抜く:
 * 青＝自分の物・灰＝まだ。暗い札の上でも形ははっきり見える＝欲しくなる）
 */
interface ShipLook { readonly lift: number; readonly grey: number; readonly shade: boolean; readonly halo: readonly (readonly [blur: number, color: string])[] }
export const SHIP_LOOK: Readonly<Record<'menu' | 'dock' | 'path' | 'later', ShipLook>> = {
  menu: { lift: 0.5, grey: 0, shade: true, halo: [] },
  dock: { lift: 0.5, grey: 0, shade: true, halo: [[2, 'rgba(150,204,250,0.75)']] },
  path: { lift: 0.8, grey: 0, shade: false, halo: [[9, 'rgba(96,160,220,0.55)'], [2.2, 'rgba(176,216,250,0.95)'], [1.4, 'rgba(176,216,250,0.95)']] },
  later: { lift: 0.9, grey: 0.5, shade: false, halo: [[8, 'rgba(104,142,176,0.5)'], [2.2, 'rgba(164,194,220,0.9)'], [1.4, 'rgba(164,194,220,0.9)']] },
};
/** 小さな絵（短い方が下の画素より小さい）は薄い陣営の色で 1 つの形に寄せる [艇の濃さ, 画素] */
const MENU_FILL: readonly [number, number] = [0.46, 34];
/** 縮めた絵 img を、色（tint）と図の明るさにした写しへ */
function menuLit(img: CanvasImageSource & { width: number; height: number }, tint: number | null, { lift, grey }: ShipLook): HTMLCanvasElement {
  const t = document.createElement('canvas');
  t.width = img.width;
  t.height = img.height;
  const q = t.getContext('2d')!;
  q.drawImage(img, 0, 0);
  if (tint !== null) {
    q.globalCompositeOperation = 'multiply';
    q.fillStyle = rgba(tint, 1);
    q.fillRect(0, 0, t.width, t.height);
  }
  // 自分を screen で重ねる＝中間の色と影が上がり、砲塔の屋根は白く飛ばない
  q.globalCompositeOperation = 'screen';
  q.globalAlpha = lift;
  if (tint === null) q.drawImage(img, 0, 0);
  else if (t.width < MENU_FILL[1]) {
    q.globalCompositeOperation = 'source-over';
    q.globalAlpha = MENU_FILL[0];
    q.fillStyle = rgba(tint, 1);
    q.fillRect(0, 0, t.width, t.height);
  }
  if (grey > 0) {
    q.globalCompositeOperation = 'saturation';
    q.globalAlpha = grey;
    q.fillStyle = '#808080';
    q.fillRect(0, 0, t.width, t.height);
  }
  // 形の外へ出た色を切る
  q.globalAlpha = 1;
  q.globalCompositeOperation = 'destination-in';
  q.drawImage(img, 0, 0);
  return t;
}

/** 絵 src（艦首が上）を長さ len・艦首を左に描き、look の影と縁を敷く（2 倍より細かい絵は半分ずつ縮める） */
export function layDown(c: CanvasRenderingContext2D, src: CanvasImageSource & { width: number; height: number }, len: number, beam: number, k: number, tint: number | null, look: ShipLook = SHIP_LOOK.menu): void {
  let img: CanvasImageSource & { width: number; height: number } = src;
  while (img.height > 2 * len * k) {
    const half = document.createElement('canvas');
    half.width = Math.max(1, Math.ceil(img.width / 2));
    half.height = Math.max(1, Math.ceil(img.height / 2));
    const h = half.getContext('2d')!;
    h.imageSmoothingQuality = 'high';
    h.drawImage(img, 0, 0, half.width, half.height);
    img = half;
  }
  img = menuLit(img, tint, look);
  c.translate(SHIP_PAD + len / 2, SHIP_PAD + beam / 2);
  c.rotate(-Math.PI / 2);
  c.imageSmoothingQuality = 'high';
  const put = (color: string, blur: number, dx = 0, dy = 0): void => {
    c.shadowColor = color;
    c.shadowBlur = blur * k;
    c.shadowOffsetX = dx * k; // 影のずれは回転に依らない画素
    c.shadowOffsetY = dy * k;
    c.drawImage(img, -beam / 2, -len / 2, beam, len);
  };
  if (look.shade) put(`rgba(0,0,0,${SHADE.a})`, SHADE.blur, SHADE.dx, SHADE.dy);
  for (const [blur, color] of look.halo) put(color, blur);
}

/** 段 t の艦の寸法（m） */
export function tierSize(data: GameData, t: RaidTierId): { lengthM: number; beamM: number } {
  const r = getEnemyRecord(data, raidTierRecordId(getRaidRules(data), t));
  return { lengthM: r.length_m, beamM: r.beam_m };
}
/** 戦闘の絵 key ができるのを待つ口（無ければ make が焼く仕事を積む・1 回に 1 つ進める）。もうできていれば undefined */
export function shipWait(scene: Phaser.Scene, key: string, make: () => void): (() => boolean) | undefined {
  if (scene.textures.exists(key) && reliefReady(key)) return undefined;
  return () => {
    if (!scene.textures.exists(key)) lateRelief(make);
    return stepReliefOf(key);
  };
}
const tierWait = (scene: Phaser.Scene, data: GameData, t: RaidTierId): (() => boolean) | undefined => shipWait(scene, allyTierTextureKey(t), () => void ensureAllyTierTextures(scene, data, [t]));
/** 段 t の元の絵（戦闘と同じ物） */
export function tierPiece(scene: Phaser.Scene, data: GameData, t: RaidTierId): StoreArtPiece {
  return { key: allyTierTextureKey(t), jobs: [], wait: tierWait(scene, data, t) };
}

/** 縮めた艦（tex-store-ship-<段>-dock／path／later。四方に SHIP_PAD・艦首は左） */
export function shipPiece(scene: Phaser.Scene, data: GameData, t: RaidTierId, at: 'dock' | 'path' | 'later', W: number): StoreArtPiece {
  const { lengthM, beamM } = tierSize(data, t);
  const px = at === 'dock' ? portGeo(W).k : portPathShipK(W);
  const len = lengthM * px;
  const beam = beamM * px;
  const p = storePiece(scene, `ship-${t}-${at}`, len + 2 * SHIP_PAD, beam + 2 * SHIP_PAD, PATH_ART_K, (c) => [() => layDown(c, source(scene, allyTierTextureKey(t)), len, beam, PATH_ART_K, null, SHIP_LOOK[at])]);
  return { ...p, wait: tierWait(scene, data, t) };
}
/** 桟橋の魚雷艇 1 隻（tex-store-pt。Elco 80 を味方の青で。艇首は左） */
export function boatPiece(scene: Phaser.Scene, data: GameData, W: number): StoreArtPiece {
  const len = PORT_BERTH.boatM * portGeo(W).k * PORT_BERTH.boatK;
  const key = boatTextureKey(getRaidRules(data).player.boatId);
  const src = source(scene, key);
  const beam = (len * src.width) / src.height;
  return { ...storePiece(scene, 'pt', len + 2 * SHIP_PAD, beam + 2 * SHIP_PAD, PATH_ART_K, (c) => [() => layDown(c, src, len, beam, PATH_ART_K, ALLY_TINT)]), wait: shipWait(scene, key, () => undefined) };
}
export function source(scene: Phaser.Scene, key: string): HTMLCanvasElement {
  return scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
}
