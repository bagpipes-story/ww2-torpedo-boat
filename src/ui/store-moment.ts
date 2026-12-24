// ストアの交換の瞬間（v0.13.7）: 付いた所の光と輪と火花・札の白い光・押した音と付いた音。交換は保存してから画面を作り直すので、作り直した画面で 1 回だけ呼ぶ（保存できた交換だけ）。
// 音の口（systems/sfx-bus）を import するのはストアの中でここだけ（tests/sfx-rules の許可表）。付いた音は前からある弾倉の終わり reload_end（かちっと納まる音。鐘 bell は結果の画面の音なので使わない）。
import Phaser from 'phaser';
import { ensureSparks, STORE_GLOW_PX } from '../assets/store-spark-art';
import { DEPTH } from '../config/game-config';
import { STAGE_AMBER, STAGE_MS, STORE_ART_NAME, type StageRect } from '../config/store-stage-config';
import { sfxUi } from '../systems/sfx-bus';

const SPARKS = 16;
const WARM = 0xffd48a;
const RING_R = 56;

/** 札を選んだ音（ボタンと同じ） */
export function storeTap(): void {
  sfxUi('ui_tap');
}
/** 品が艇（艦・桟橋）に付いた音 */
export function storeFit(): void {
  sfxUi('reload_end');
}

/** 付いた所の光: にじみ 2 枚・広がる輪・外へ走る火花 16（350 ms。終わったら全部消す）。r は輪の大きさ */
export function storeBurst(scene: Phaser.Scene, x: number, y: number, r = RING_R, depth: number = DEPTH.hud - 1): void {
  const key = ensureSparks(scene);
  const all: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.Image | Phaser.GameObjects.Arc>(o: T, d = 0): T => {
    all.push(o.setDepth(depth + d).setBlendMode(Phaser.BlendModes.ADD).setName(STORE_ART_NAME));
    return o;
  };
  const ms = STAGE_MS.burst;
  const warm = add(scene.add.image(x, y, key.glow).setTint(WARM).setAlpha(0.8).setScale((r * 2.2) / STORE_GLOW_PX));
  const core = add(scene.add.image(x, y, key.glow).setAlpha(0.95).setScale((r * 1.1) / STORE_GLOW_PX));
  const ring = add(scene.add.circle(x, y, r).setStrokeStyle(3, WARM, 0.95), 0.1).setScale(0.35);
  scene.tweens.add({ targets: warm, scale: (r * 4) / STORE_GLOW_PX, alpha: 0, duration: ms * 1.4, ease: 'Quad.easeOut' });
  scene.tweens.add({ targets: core, scale: (r * 0.6) / STORE_GLOW_PX, alpha: 0, duration: ms, ease: 'Quad.easeIn' });
  scene.tweens.add({ targets: ring, scale: 1.35, alpha: 0, duration: ms, ease: 'Cubic.easeOut' });
  for (let i = 0; i < SPARKS; i++) {
    // 向きと長さは番号から（乱数なし）
    const a = (i * 2 * Math.PI) / SPARKS + (i % 3) * 0.11;
    const far = r * (1.35 + 0.28 * (i % 4));
    const s = add(scene.add.image(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35, key.spark), 0.2);
    s.setRotation(a + Math.PI).setTint(i % 3 === 0 ? 0xffffff : STAGE_AMBER).setScale(0.45 + 0.12 * (i % 3), 0.55);
    scene.tweens.add({ targets: s, x: x + Math.cos(a) * far, y: y + Math.sin(a) * far, alpha: { from: 1, to: 0 }, scaleX: 0.2, duration: ms * (0.8 + 0.1 * (i % 4)), ease: 'Quad.easeOut' });
  }
  scene.time.delayedCall(ms * 1.5, () => { for (const o of all) o.destroy(); });
}

/** 札（とドックの行・強化の帯）の白い光（0.34 → 0。450 ms） */
export function storeFlash(scene: Phaser.Scene, r: StageRect, depth: number = DEPTH.hud + 2): void {
  const o = scene.add.rectangle(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, 0xfff0d2, 0.34).setDepth(depth).setName(STORE_ART_NAME);
  scene.tweens.add({ targets: o, alpha: 0, duration: STAGE_MS.flash, ease: 'Quad.easeOut', onComplete: () => o.destroy() });
}
