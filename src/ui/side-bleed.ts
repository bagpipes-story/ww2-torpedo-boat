// 左右の safe-area の下まで広げた所（v0.13.19。config/screen-bleed。−x〜0 と GAME_WIDTH〜）の見せ方: 戦闘は海がそのまま続く。メニューは黒い帯で閉じる（今までと同じ見え方）。
// 画面いっぱいに貼った暗がりの絵（一時停止）は、端の 1 画素の列を伸ばして続ける。はみ出しの無い端末では何も作らない。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, SCENE_KEYS } from '../config/game-config';
import { SCREEN_BLEED } from '../config/screen-bleed';

/** 継ぎ目に隙間を出さない重なり px と、どの物より手前の深さ */
const LAP = 2;
const FRONT = 1e6;

/** 左右を黒で閉じる（枠の外に置いた物・大きい絵の縁を見せない） */
function closeSides(scene: Phaser.Scene): void {
  const b = SCREEN_BLEED.x;
  for (const x of [-b - LAP, GAME_WIDTH]) scene.add.rectangle(x, 0, b + LAP, GAME_HEIGHT, 0x000000).setOrigin(0, 0).setDepth(FRONT).setName('side-bar');
}
/** Boot で 1 回: メニューのシーンは、できるたびに左右を閉じる（戦闘・一時停止は閉じない）。はみ出しの無い端末では何もしない */
export function installSides(game: Phaser.Game): void {
  if (SCREEN_BLEED.x === 0) return;
  const open: readonly string[] = [SCENE_KEYS.boot, SCENE_KEYS.mission, SCENE_KEYS.hud, SCENE_KEYS.raid, SCENE_KEYS.raidHud, SCENE_KEYS.pause];
  for (const key of Object.values(SCENE_KEYS)) {
    if (open.includes(key)) continue;
    const scene = game.scene.getScene(key);
    scene?.events.on('create', () => closeSides(scene));
  }
}

/** 0〜GAME_WIDTH に貼った絵の左右の端の列を、広げた所へ伸ばす */
export function stretchSides(scene: Phaser.Scene, img: Phaser.GameObjects.Image): void {
  const b = SCREEN_BLEED.x;
  if (b === 0) return;
  const t = img.texture;
  const src = t.source[0]!;
  if (!t.has('side-l')) t.add('side-l', 0, 0, 0, 1, src.height);
  if (!t.has('side-r')) t.add('side-r', 0, src.width - 1, 0, 1, src.height);
  for (const [f, x] of [['side-l', -b], ['side-r', GAME_WIDTH]] as const) {
    scene.add.image(x, 0, t.key, f).setOrigin(0, 0).setDisplaySize(b, GAME_HEIGHT).setDepth(img.depth).setAlpha(img.alpha).setName('side-pic');
  }
}
