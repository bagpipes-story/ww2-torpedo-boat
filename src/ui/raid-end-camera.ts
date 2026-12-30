// 殴り込みの夜の終わりのカメラ（v0.13.20）: 決着の少し後から、終わった戦闘の主役（旗艦。全滅の夜は自分の艇が沈んだ所）を、結果の字の無い右上へすっと寄せる＝画面の外で沈んだ旗艦も見える。
// 一時停止の画面の ui/pause-camera と同じ考え（追いのずれを替えるだけ）。世界はもう止まっている＝見た目だけ。
// 追いのずれは世界の場面（systems/battle-view）が毎フレーム書く。Phaser は上のシーン（HUD）を先に回すので、世界の場面の update の後（POST_UPDATE）に上から書く。
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../config/game-config';
import { RAID_END_CAM as C } from '../config/raid-end-config';
import type { InputState } from '../core/input-state';
import { easeSine } from '../core/result-reveal';

type Point = { readonly x: number; readonly y: number };

export class RaidEndCamera {
  private s = 0;

  private readonly zoom: number;

  /** own は追う点（乗っている隊の隊長艇）・at は寄せる物（世界の m）・lengthM はその絵の長さ（大和型は字と帯に掛からないだけ引く） */
  constructor(private readonly world: Phaser.Scene, private readonly input: InputState, private readonly own: Point, private readonly at: Point, lengthM = 0) {
    this.zoom = Math.min(1, C.fitPx / Math.max(1, lengthM));
    world.events.on(Phaser.Scenes.Events.POST_UPDATE, this.step, this);
  }

  private step(_time: number, deltaMs: number): void {
    this.s += Math.min(0.1, deltaMs / 1000);
    const { input } = this;
    input.panoOn = input.zoomOn = input.lookout = false; // 見張り・拡大・全景・つまみの引き寄せは、終わった夜には効かない
    input.zoomRequest = this.zoom;
    const k = easeSine((this.s - C.waitS) / C.s);
    if (k <= 0) return;
    const { own, at } = this;
    const cam = this.world.cameras.main;
    const z = cam.zoom / RENDER_SCALE;
    // 主役を画面の (W × C.x, C.y) へ置く時の、カメラの真ん中
    const mx = at.x - (GAME_WIDTH * C.x - GAME_WIDTH / 2) / z;
    const my = at.y - (C.y - GAME_HEIGHT / 2) / z;
    const { x, y } = cam.followOffset;
    cam.setFollowOffset(x + (own.x - mx - x) * k, y + (own.y - my - y) * k);
  }

  destroy(): void {
    this.world.events.off(Phaser.Scenes.Events.POST_UPDATE, this.step, this);
  }
}
