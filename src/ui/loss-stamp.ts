// 味方の艦の沈没の印（v0.13.20 IP1。ユーザーの言葉 2026-12-31「艦艇の撃沈表示が敵と味方一緒ですか？一緒であれば敵と味方わかるようにしてください」）: 沈む艦のそばに、青い「沈没」と青い艦影・「味方」の名。
// 敵の撃沈（ui/stamp。金の「撃沈」・赤い艦影）とは語も色も動きも別: 判のようには出ず、静かに現れて、船と一緒にゆっくり沈みながら消える。金の線・光・音は無い。
// 出るのは殴り込みの友軍艦・us_01 の僚艇・jp_04 の輸送船（艇の沈没は上の 1 行だけ＝24 隻もいる）。画面の外の沈没も上の 1 行が言うので、写っている時だけ。敵の印と重なる時は下か上へよける。確保は作る時だけ（§7）。
import { SIL_OF } from '../assets/hud-silhouettes';
import { nameIn } from '../assets/hud-atlas-stamps';
import type { HudFrame } from '../assets/hud-atlas-build';
import { GAME_WIDTH } from '../config/game-config';
import { INK_BLUE, INK_IVORY } from '../config/hud-ink-config';
import { TARGET_ESCORT, TARGET_PT, type HudTelemetry } from '../core/hud-telemetry';
import { seaX, seaY, type SeaView } from '../core/sea-view';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { Stamp } from './stamp';
import { clampX, clampY, stampAway, stampSpot, type StampSpot } from './stamp-place';

const LIFE_S = 2.8;
const IN_S = 0.3;
const OUT_S = 0.9;
/** 全景の間は、海図を隠さないよう小さく */
const PANO_K = 0.62;
/** 出ている間に沈む px・船から字まで px・敵の印とよける間 px */
const SINK_PX = 16;
const UP = 92;
const CLEAR = 132;

export class LossStamp implements HudDrawable {
  private readonly word: HudFrame;
  private readonly own: HudFrame;
  private readonly glow: HudFrame;
  private readonly names: readonly HudFrame[];
  private readonly escort: HudFrame;
  private readonly ships: readonly HudFrame[];
  private readonly spot: StampSpot = { dx: 0, dy: 0, fixed: false, own: false };
  private seq = 0;
  private kind = -1;
  private ageS = 0;
  private wx = 0;
  private wy = 0;
  private k = 1;
  x = 0;
  y = 0;

  constructor(pen: HudPen, private readonly sea: () => SeaView | null, private readonly foe: Stamp) {
    this.word = pen.frameOf('st-lost');
    this.own = pen.frameOf('st-own');
    this.glow = pen.frameOf('glow');
    this.names = Array.from({ length: TARGET_PT }, (_, i) => pen.frameOf(`st-name${i}`));
    this.escort = pen.frameOf('st-escort');
    this.ships = Array.from({ length: TARGET_PT + 1 }, (_, i) => pen.frameOf(SIL_OF[i]!));
  }

  /** 始まりの通し番号（それより前の沈没は出さない） */
  begin(t: HudTelemetry | undefined): void {
    this.seq = t?.lossSeq ?? 0;
  }

  get shown(): boolean { return this.kind >= 0; }
  get halfW(): number { return (this.word.w / 2 + 24) * this.k; }

  /** 毎フレーム（敵の印を進めた後）。dt は実秒 */
  update(t: HudTelemetry | null, dt: number): void {
    const v = this.sea();
    if (t && t.lossSeq !== this.seq) {
      this.seq = t.lossSeq;
      if (v && !stampAway(GAME_WIDTH, seaX(v, GAME_WIDTH, t.lossX), seaY(v, t.lossY))) this.play(v, t.lossKind, t.lossX, t.lossY);
    }
    if (this.kind < 0) return;
    this.ageS += dt;
    if (this.ageS >= LIFE_S || !v) {
      this.kind = -1;
      return;
    }
    this.place(v);
  }

  private play(v: SeaView, kind: number, wx: number, wy: number): void {
    this.kind = kind;
    this.ageS = 0;
    this.wx = wx;
    this.wy = wy;
    const k = (this.k = v.pano ? PANO_K : 1);
    stampSpot(v, GAME_WIDTH, seaX(v, GAME_WIDTH, wx), seaY(v, wy), (this.word.w / 2) * k, (this.word.h / 2 + 30) * k, UP * k, this.spot, null);
  }

  private place(v: SeaView): void {
    const { spot, foe } = this;
    const hw = (this.word.w / 2) * this.k;
    const bx = spot.fixed ? spot.dx : spot.own ? v.boatX + spot.dx : seaX(v, GAME_WIDTH, this.wx) + spot.dx;
    const by = spot.fixed ? spot.dy : spot.own ? v.boatY + spot.dy : seaY(v, this.wy) + spot.dy;
    this.y = clampY(by, 50);
    this.x = clampX(GAME_WIDTH, bx, hw, this.y + 60);
    if (foe.shown && Math.abs(foe.x - this.x) < foe.halfW + hw && Math.abs(foe.y - this.y) < CLEAR) this.y = foe.y + (foe.y > 360 ? -CLEAR : CLEAR);
  }

  /** 上に別の画面が出る・全景を開いた */
  fade(): void {
    this.ageS = Math.max(this.ageS, LIFE_S - OUT_S * 0.4);
  }

  draw(p: HudPen): void {
    if (this.kind < 0) return;
    const { word, own, x, k, ageS: t } = this;
    const a = Math.min(1, t / IN_S) * Math.min(1, (LIFE_S - t) / OUT_S);
    const y = this.y + SINK_PX * (t / LIFE_S);
    p.imgXY(this.glow, x, y + 16 * k, (word.w * 1.5 * k) / this.glow.w, (word.h * 2.2 * k) / this.glow.h, 0x02060d, 0.5 * a);
    p.img(word, x, y, 0xffffff, a, k);
    const escort = this.kind === TARGET_ESCORT; // 僚艇は名だけで味方と分かる
    const name = escort ? this.escort : this.names[this.kind]!;
    const ship = this.ships[escort ? TARGET_PT : this.kind] ?? this.ships[0]!;
    const nameW = (escort ? name.w : own.w + name.w - nameIn()) * k;
    const total = (ship.w * 0.8 + 8) * k + nameW;
    const yy = y + 45 * k;
    p.img(ship, x - total / 2 + ship.w * 0.4 * k, yy, INK_BLUE, a, 0.8 * k);
    if (!escort) p.img(own, x + total / 2 - nameW + (own.w / 2) * k, yy, INK_IVORY, a, k);
    p.img(name, x + total / 2 - (name.w / 2) * k, yy, INK_IVORY, a, k);
  }
}
