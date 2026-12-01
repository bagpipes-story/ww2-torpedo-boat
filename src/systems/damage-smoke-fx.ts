// 中破の煙（v0.9.1 IP2。実機 2 回目のユーザーの要望 2026-12-01「輸送船、撃沈2発必要な駆逐艦、重巡、戦艦ともにHPが半分になった段階で煙を上げる演出」）の絵の持ち主。
// 敵の艦の隊（systems/destroyer-group。自艇が攻める艦だけ＝味方の卯月・フィッチ・コリー・大発・PT・S ボートは隊にいない）の艦ごとに、中破（core/damage-smoke の torpedoHalfDamaged＝
// 沈む本数 2 以上で命中が半分以上、輸送船は 37mm・40mm の炎上＝systems/transport-gunfire の burning）から沈み始めるか去るまで、灰黒の煤煙の玉（tex-damage-smoke）を
// 艦の煙突のあたりから決まった間隔で出し、風下へ流して膨らませる（艦が動けば煙の帯が尾を引く＝艦に付いていく）。既存の火災の炎と煙（systems/fire-fx。命中した艦の小さな炎と煙）の
// 下に重ねる（中破から煙がはっきり太くなる）。見えない艦は出さず、見えなくなった艦の玉は 0.3 秒で消す（隠れた敵の位置を指さない＝fire-fx の R26 と同じ）。
// 世界は読むだけ（art-rules）。乱数を引かない（揺れは core/damage-smoke の決まった hash）＝世界は 1 ビットも変わらない。§7: 確保は constructor だけ（Image のプール・型付き配列）。
// 作るのは world-art が 1 回: 中破できる艦（沈む本数 2 以上）か砲で沈む輸送船のいる世界だけ（無い任務は null＝物も絵の鍵も増えない）。
import type Phaser from 'phaser';
import {
  DMG_SMOKE_ALPHA, DMG_SMOKE_DEPTH, DMG_SMOKE_DRIFT_DEG, DMG_SMOKE_DRIFT_JITTER_DEG, DMG_SMOKE_DRIFT_MPS, DMG_SMOKE_FADE_IN, DMG_SMOKE_FORE_SHARE, DMG_SMOKE_HIDE_S, DMG_SMOKE_INTERVAL_S,
  DMG_SMOKE_JITTER_SHARE, DMG_SMOKE_LIFE_S, DMG_SMOKE_PUFFS, DMG_SMOKE_R0_M, DMG_SMOKE_R1_M, DMG_SMOKE_SPEED_JITTER, DMG_SMOKE_TEX_KEY, DMG_SMOKE_TEX_PX,
} from '../config/damage-smoke-art-config';
import { RENDER_SCALE } from '../config/game-config';
import { damageSmokeAlpha, damageSmokeRadiusM, smokeHash01, torpedoHalfDamaged } from '../core/damage-smoke';
import { ensureDamageSmokeTexture } from '../assets/damage-smoke-art';

type Img = { readonly visible: boolean; readonly alpha: number };
const MIN_ALPHA = 0.1;
const DEG = Math.PI / 180;

/** 世界から読む物（MissionWorld がそのまま満たす） */
export interface DamageSmokeWorldView {
  readonly destroyers: {
    readonly ships: readonly {
      readonly sprite: Img;
      readonly state: { readonly x: number; readonly y: number; readonly headingDeg: number };
      readonly hitsTaken: number;
      readonly out: boolean;
      readonly spec: { readonly hitsToSink: number; readonly lengthM: number; readonly beamM: number };
    }[];
  } | null;
  readonly arms: { readonly tgun: { readonly index: number; readonly state: { readonly burning: boolean } } | null } | null;
}

export class DamageSmokeFx {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly owner = new Int16Array(DMG_SMOKE_PUFFS).fill(-1);
  private readonly age = new Float32Array(DMG_SMOKE_PUFFS).fill(Infinity);
  private readonly hidden = new Float32Array(DMG_SMOKE_PUFFS);
  private readonly px = new Float32Array(DMG_SMOKE_PUFFS);
  private readonly py = new Float32Array(DMG_SMOKE_PUFFS);
  private readonly vx = new Float32Array(DMG_SMOKE_PUFFS);
  private readonly vy = new Float32Array(DMG_SMOKE_PUFFS);
  private readonly emitIn: Float32Array;
  private readonly count: Uint32Array;
  private readonly vis: Uint8Array;
  private next = 0;
  private readonly perM = (1 / (DMG_SMOKE_TEX_PX / 2)) / RENDER_SCALE;

  private constructor(scene: Phaser.Scene, private readonly w: DamageSmokeWorldView, n: number) {
    ensureDamageSmokeTexture(scene);
    for (let i = 0; i < DMG_SMOKE_PUFFS; i++) this.imgs.push(scene.add.image(0, 0, DMG_SMOKE_TEX_KEY).setDepth(DMG_SMOKE_DEPTH).setVisible(false));
    this.emitIn = new Float32Array(n);
    this.count = new Uint32Array(n);
    this.vis = new Uint8Array(n);
  }

  /** 中破できる艦（沈む本数 2 以上）か砲で沈む輸送船のいる世界だけ作る（無ければ null） */
  static of(scene: Phaser.Scene, w: DamageSmokeWorldView): DamageSmokeFx | null {
    const g = w.destroyers;
    if (!g) return null;
    const any = g.ships.some((s) => s.spec.hitsToSink >= 2) || (w.arms !== null && w.arms.tgun !== null);
    return any ? new DamageSmokeFx(scene, w, g.ships.length) : null;
  }

  /** 艦 i が中破している（沈み始めた・去った艦は出さない） */
  private damaged(i: number): boolean {
    const s = this.w.destroyers!.ships[i]!;
    if (s.out) return false;
    const tg = this.w.arms ? this.w.arms.tgun : null;
    return torpedoHalfDamaged(s.hitsTaken, s.spec.hitsToSink) || (tg !== null && tg.index === i && tg.state.burning);
  }

  /** 毎フレーム（world-art から。船体の絵の同期の後） */
  update(realDt: number): void {
    const ships = this.w.destroyers!.ships;
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i]!;
      const shown = s.sprite.visible && s.sprite.alpha >= MIN_ALPHA;
      this.vis[i] = shown ? 1 : 0;
      if (!shown || !this.damaged(i)) {
        this.emitIn[i] = 0;
        continue;
      }
      this.emitIn[i] = this.emitIn[i]! - realDt;
      if (this.emitIn[i]! > 0) continue;
      this.emitIn[i] = DMG_SMOKE_INTERVAL_S;
      this.emit(i, s.state, s.spec.lengthM, s.spec.beamM);
    }
    for (let k = 0; k < DMG_SMOKE_PUFFS; k++) {
      if (this.age[k] === Infinity) continue;
      const img = this.imgs[k]!;
      this.age[k] = this.age[k]! + realDt;
      const o = this.owner[k]!;
      if (o >= 0 && !this.vis[o]) this.hidden[k] = this.hidden[k]! + realDt;
      const u = this.age[k]! / DMG_SMOKE_LIFE_S;
      const a = damageSmokeAlpha(u, DMG_SMOKE_ALPHA, DMG_SMOKE_FADE_IN, this.hidden[k]!, DMG_SMOKE_HIDE_S);
      if (a <= 0) {
        this.age[k] = Infinity;
        if (img.visible) img.setVisible(false);
        continue;
      }
      this.px[k] = this.px[k]! + this.vx[k]! * realDt;
      this.py[k] = this.py[k]! + this.vy[k]! * realDt;
      img.setPosition(this.px[k]!, this.py[k]!).setScale(damageSmokeRadiusM(u, DMG_SMOKE_R0_M, DMG_SMOKE_R1_M) * this.perM).setAlpha(a);
      if (!img.visible) img.setVisible(true);
    }
  }

  private emit(i: number, at: { readonly x: number; readonly y: number; readonly headingDeg: number }, lenM: number, beamM: number): void {
    const k = this.next;
    this.next = (k + 1) % DMG_SMOKE_PUFFS;
    const n = (i << 20) + this.count[i]!++;
    const h = at.headingDeg * DEG;
    const fore = lenM * DMG_SMOKE_FORE_SHARE;
    const j = beamM * DMG_SMOKE_JITTER_SHARE;
    const ang = (DMG_SMOKE_DRIFT_DEG + (smokeHash01(n * 4 + 2) * 2 - 1) * DMG_SMOKE_DRIFT_JITTER_DEG) * DEG;
    const sp = DMG_SMOKE_DRIFT_MPS * (1 + (smokeHash01(n * 4 + 3) * 2 - 1) * DMG_SMOKE_SPEED_JITTER);
    this.owner[k] = i;
    this.age[k] = 0;
    this.hidden[k] = 0;
    this.px[k] = at.x + Math.sin(h) * fore + (smokeHash01(n * 4) * 2 - 1) * j;
    this.py[k] = at.y - Math.cos(h) * fore + (smokeHash01(n * 4 + 1) * 2 - 1) * j;
    this.vx[k] = Math.sin(ang) * sp;
    this.vy[k] = -Math.cos(ang) * sp;
  }

  destroy(): void {
    for (const g of this.imgs) g.destroy();
    this.imgs.length = 0;
  }
}
