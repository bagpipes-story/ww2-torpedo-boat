// 暴風の中の自艇の水しぶき（v0.13.4）: 安全速力を超えている間、舳先から左右へ小さい幕（叩かれる前の合図）、叩きつけのたびに大きい幕と海に残る泡、横揺れの蹴り。
// 判断は core/storm（state.over・叩きつけの回数）。ここは絵だけ＝論理に書かない。§7: 確保は constructor だけ・枠を使い回す。
import type Phaser from 'phaser';
import { STORM_TEX } from '../assets/storm-art';
import {
  STORM_DEPTH, STORM_KICK_DECAY, STORM_KICK_DEG, STORM_KICK_RAD_S, STORM_SLAM_LIFE_S, STORM_SLAM_PX_PER_M, STORM_SLAM_SLOTS, STORM_SLAM_STEM, STORM_SLAM_TEX, STORM_SLAM_WASH_S,
  STORM_SPRAY_EVERY_S, STORM_SPRAY_LIFE_S, STORM_SPRAY_SLOTS,
} from '../config/storm-art-config';
import type { BoatState } from '../core/boat-motion';
import { clamp, degToRad } from '../core/units';

/** 舳先は艇の中心から何 m 前か（絵の艇の長さに合わせる） */
const BOW_M = 21;
const DEAD = 9;

export class StormSprayFx {
  /** 横揺れに足す蹴り（度） */
  kickDeg = 0;
  private readonly sheets: Phaser.GameObjects.Image[] = [];
  private readonly wash: Phaser.GameObjects.Image[] = [];
  private readonly sprays: Phaser.GameObjects.Image[] = [];
  private readonly sheetT = new Float32Array(STORM_SLAM_SLOTS).fill(DEAD);
  private readonly sheetS = new Float32Array(STORM_SLAM_SLOTS);
  private readonly sprayT = new Float32Array(STORM_SPRAY_SLOTS).fill(DEAD);
  private readonly sprayS = new Float32Array(STORM_SPRAY_SLOTS);
  private nextSheet = 0;
  private nextSpray = 0;
  private wait = 0;
  private kickT = DEAD;
  private kickSign = 1;

  constructor(scene: Phaser.Scene, private readonly safeMps: number, private readonly fullMps: number) {
    const ox = STORM_SLAM_STEM[0] / STORM_SLAM_TEX[0];
    const oy = STORM_SLAM_STEM[1] / STORM_SLAM_TEX[1];
    for (let i = 0; i < STORM_SLAM_SLOTS; i++) {
      this.wash.push(scene.add.image(0, 0, STORM_TEX.slam, 'p3').setOrigin(ox, oy).setDepth(STORM_DEPTH.foam).setVisible(false));
      this.sheets.push(scene.add.image(0, 0, STORM_TEX.slam, 'p0').setOrigin(ox, oy).setDepth(STORM_DEPTH.slam).setVisible(false));
    }
    for (let i = 0; i < STORM_SPRAY_SLOTS; i++) this.sprays.push(scene.add.image(0, 0, STORM_TEX.slam, 'p1').setOrigin(ox, oy).setDepth(STORM_DEPTH.spray).setVisible(false));
  }

  /** 速すぎる度合い 0〜1（安全速力 → 全速） */
  private excess(b: BoatState): number {
    return clamp((b.speedMps - this.safeMps) / (this.fullMps - this.safeMps), 0, 1);
  }

  /** 叩きつけ 1 回（StormFront.step から。1 ステップに何回でも 1 枚） */
  slam(b: BoatState): void {
    const i = this.nextSheet;
    this.nextSheet = (i + 1) % STORM_SLAM_SLOTS;
    this.sheetT[i] = 0;
    this.sheetS[i] = 0.92 + 0.24 * this.excess(b);
    this.place(this.wash[i]!, b);
    this.wash[i]!.setFlipX(this.kickSign < 0);
    this.sheets[i]!.setFlipX(this.kickSign < 0);
    this.kickT = 0;
    this.kickSign = -this.kickSign;
  }

  private place(img: Phaser.GameObjects.Image, b: BoatState): void {
    const h = degToRad(b.headingDeg);
    img.setPosition(b.x + Math.sin(h) * BOW_M, b.y - Math.cos(h) * BOW_M).setAngle(b.headingDeg);
  }

  tint(foam: number): void {
    for (const g of this.sheets) g.setTint(foam);
    for (const g of this.wash) g.setTint(foam);
    for (const g of this.sprays) g.setTint(foam);
  }

  update(dt: number, over: boolean, b: BoatState): void {
    const unit = 1 / STORM_SLAM_PX_PER_M;
    if (over) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.wait = STORM_SPRAY_EVERY_S;
        const i = this.nextSpray;
        this.nextSpray = (i + 1) % STORM_SPRAY_SLOTS;
        this.sprayT[i] = 0;
        this.sprayS[i] = 0.44 + 0.24 * this.excess(b);
        this.sprays[i]!.setFlipX((i & 1) === 1);
      }
    }
    for (let i = 0; i < STORM_SPRAY_SLOTS; i++) {
      if (this.sprayT[i] === DEAD) continue;
      const q = (this.sprayT[i]! + dt) / STORM_SPRAY_LIFE_S;
      const g = this.sprays[i]!;
      if (q >= 1) {
        this.sprayT[i] = DEAD;
        g.setVisible(false);
        continue;
      }
      this.sprayT[i] = this.sprayT[i]! + dt;
      this.place(g, b);
      g.setScale(unit * this.sprayS[i]! * (0.55 + 0.6 * q)).setAlpha(0.85 * Math.min(1, q * 6) * (1 - q * q)).setVisible(true);
    }
    for (let i = 0; i < STORM_SLAM_SLOTS; i++) {
      if (this.sheetT[i] === DEAD) continue;
      const t = this.sheetT[i]! + dt;
      this.sheetT[i] = t;
      const g = this.sheets[i]!;
      const q = t / STORM_SLAM_LIFE_S;
      if (q < 1) {
        const out = 1 - (1 - q) * (1 - q);
        this.place(g, b);
        const f = q < 0.16 ? 'p0' : q < 0.58 ? 'p1' : 'p2';
        if (g.frame.name !== f) g.setFrame(f, false, false);
        g.setScale(unit * this.sheetS[i]! * (0.66 + 0.42 * out)).setAlpha(q < 0.5 ? 1 : (1 - q) * 2).setVisible(true);
      } else if (g.visible) g.setVisible(false);
      const w = t / STORM_SLAM_WASH_S;
      if (w >= 1) {
        this.sheetT[i] = DEAD;
        this.wash[i]!.setVisible(false);
      } else this.wash[i]!.setScale(unit * (0.6 + 0.5 * w)).setAlpha(0.8 * (1 - w)).setVisible(true);
    }
    if (this.kickT < DEAD) {
      this.kickT += dt;
      this.kickDeg = this.kickSign * STORM_KICK_DEG * Math.exp(-STORM_KICK_DECAY * this.kickT) * Math.sin(STORM_KICK_RAD_S * this.kickT);
      if (this.kickT > 1.2) {
        this.kickT = DEAD;
        this.kickDeg = 0;
      }
    }
  }

  destroy(): void {
    for (const g of this.sheets) g.destroy();
    for (const g of this.wash) g.destroy();
    for (const g of this.sprays) g.destroy();
  }
}
