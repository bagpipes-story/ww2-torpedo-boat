// Result の一枚絵の持ち主（v0.13.6）: 終わり方の絵を 1 コマに 1 つずつ描き（暗い幕の下）、描けたら幕を開ける。絵は Title と同じゆっくりしたゆれ・光の層は明滅。
// 物は 絵・光・暗がり・幕 の 4 つだけ。update は位置・倍率・濃さを書くだけ（確保なし。§7）。
import Phaser from 'phaser';
import { dropHeroTextures, runHeroJob, type HeroJob } from '../assets/poster-art';
import { POSTER_H, POSTER_W } from '../assets/poster-scene';
import { ensureResultScrim, resultHeroJob, RESULT_HERO_BASE, RESULT_HERO_GLOW } from '../assets/result-poster';
import type { ResultSceneOpts } from '../assets/result-art';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/game-config';
import { TITLE_ART_NAME, TITLE_HERO_PAN_PX, TITLE_HERO_PAN_S, TITLE_HERO_ZOOM, TITLE_HERO_ZOOM_AMP, TITLE_HERO_ZOOM_S } from '../config/title-layout-config';
import type { ResultSceneKind } from '../core/result-scene-kind';

const TAU = Math.PI * 2;
const GLOW_A = 0.94;
const GLOW_AMP = 0.06;

export class ResultHero {
  private job: HeroJob;
  private base: Phaser.GameObjects.Image | null = null;
  private glow: Phaser.GameObjects.Image | null = null;
  private readonly curtain: Phaser.GameObjects.Rectangle;
  private t = 0;

  constructor(private readonly scene: Phaser.Scene, id: string, private readonly kind: ResultSceneKind, o: ResultSceneOpts, achieved: boolean) {
    this.job = resultHeroJob(scene, id, kind, o);
    scene.add.image(0, 0, ensureResultScrim(scene, achieved)).setOrigin(0, 0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(4).setName(TITLE_ART_NAME);
    this.curtain = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x03060c).setDepth(5).setName(TITLE_ART_NAME);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => dropHeroTextures(scene, []));
  }

  /** curtain 0〜1（1 = 開いた）・dawn 0〜1（光の層の濃さ）は現れ方の時計（core/result-reveal）から。絵がまだなら幕は閉じたまま */
  update(dtMs: number, curtain: number, dawn: number): void {
    this.t += Math.min(dtMs, 100) / 1000;
    if (this.base === null) {
      if (!runHeroJob(this.job)) return;
      this.base = this.scene.add.image(0, 0, RESULT_HERO_BASE).setDepth(1).setName(TITLE_ART_NAME);
      this.glow = this.scene.add.image(0, 0, RESULT_HERO_GLOW).setDepth(1.2).setBlendMode(Phaser.BlendModes.ADD).setName(TITLE_ART_NAME).setVisible(this.kind === 'home'); // 光の層は達成の朝焼けだけ
    }
    if (this.curtain.visible) this.curtain.setAlpha(1 - curtain).setVisible(curtain < 1);
    const t = this.t;
    const s = TITLE_HERO_ZOOM + TITLE_HERO_ZOOM_AMP * Math.sin((TAU * t) / TITLE_HERO_ZOOM_S);
    const x = GAME_WIDTH / 2 + TITLE_HERO_PAN_PX * Math.sin((TAU * t) / TITLE_HERO_PAN_S);
    this.base.setPosition(x, GAME_HEIGHT / 2).setDisplaySize(POSTER_W * s, POSTER_H * s);
    this.glow!.setPosition(x, GAME_HEIGHT / 2).setDisplaySize(POSTER_W * s, POSTER_H * s).setAlpha((0.25 + 0.75 * dawn) * (GLOW_A + GLOW_AMP * Math.sin(t * 1.7)));
  }

  /** 残りの仕事を描き切る（画面写しの道具だけ） */
  finish(): void {
    if (this.base === null) while (!runHeroJob(this.job));
  }
}
