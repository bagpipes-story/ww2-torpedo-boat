// 海の上の名札（僚艇・帰投地点・礁の名など）を、「拡大」の間はふだんの大きさのまま、「全景」の間は隠す（v0.13.18）。名札は世界の大きさで描いてあるので、そのままだと拡大で 3 倍に、全景では粒になる
// （全景では端の印が物の所に立つ＝ui/edge-marker）。ふだんの引き・見張り・ピンチの範囲では何もしない（大きさは 1 のまま）。
// 自分で画面の大きさに合わせている字（VIEW_FIXED_NAME・VIEW_SLIDE_NAME を付けた物）の大きさは触らない。確保は拡大か全景に入った時と、初めて見た字だけ（§7）。
// v0.13.20: 盤・舵輪・札の下に入った字は、その間だけ薄れて消える（透けた所から切れ端が見える。ui/hud-cover）。画面の横の余白（切り欠きの帯）に真ん中が出た字と、上か下の縁で切れた字も出さない。
//   隠れ場所の名（VIEW_SLIDE_NAME）は、消える前に自分の幅まで横へ滑ってよける。艇の下に付く名（VIEW_FLIP_NAME）は、画面の下に切れるか盤の下に入るなら艇の上へ回る。
//   場所と濃さの持ち主は字を作った側＝ここは描く直前にだけ足して、描いた直後に戻す（持ち主の書き込みとぶつからない）。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../config/game-config';
import { SCREEN_BLEED } from '../config/screen-bleed';
import { ESCORT_LABEL_OFFSET_M } from '../config/ui-config';
import { VIEW_FIXED_NAME, VIEW_FLIP_NAME, VIEW_SLIDE_NAME, viewLabelScale } from '../config/view-config';
import { HUD_COVER, HUD_ROOM_FULL, REGISTRY_KEY_HUD_ROOM, hudCover, slideClear, type HudRoom } from '../ui/hud-cover';

/** 掛かりを見直す間（コマ）・薄れる秒・滑る速さ（1 秒あたり）・下の縁の余白 px（行きと帰り） */
const COVER_EVERY = 5;
/** 始まりの間は毎コマ見る（出だしの 1 コマ目から、盤の下と画面の外の字を出さない） */
const COVER_FIRST = 20;
const FADE_S = 0.15;
const EASE = 14;
const FOOT = { out: 6, back: 26 } as const;
/** 字の高さのこの割合まで画面の上か下へ切れたら隠す・戻す（切れ端だけの字を縁に残さない） */
const CUT = { hide: 0.22, show: 0.05 } as const;
/** これより速く場所を替える時は、滑らずに消えて出る px */
const JUMP_PX = 70;

type Txt = Phaser.GameObjects.Text;
interface LabelState {
  /** 出している濃さ 0〜1・隠す側か・横のずらし（今と行き先 px）・上へ回っているか */
  f: number; hid: boolean; px: number; to: number; up: boolean;
  /** 描く間だけ替えた値の元 */
  on: boolean; a: number; x: number; y: number;
}
const STATES = new WeakMap<object, LabelState>();
/** 字 t の今の見せ方（まだ見ていなければ undefined。systems/sea-watch が、消えている字と動かした字を正しい所で数える） */
export const labelStateOf = (t: object): { readonly f: number } | undefined => STATES.get(t);
/** 字 t の描く所のずれ（世界の m） */
export function labelShiftX(t: object, k: number): number {
  return (STATES.get(t)?.px ?? 0) / k;
}
export function labelShiftY(t: { readonly displayHeight: number }): number {
  return STATES.get(t)?.up === true ? -(2 * ESCORT_LABEL_OFFSET_M + t.displayHeight) : 0;
}

export class ViewLabels {
  private readonly texts: Txt[] = [];
  /** 見えている字（COVER_EVERY コマに 1 回集め直す） */
  private readonly live: Txt[] = [];
  private k = 1;
  private tick = 0;

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.on('prerender', this.push, this);
    scene.events.on('render', this.pop, this);
    scene.events.once('shutdown', () => {
      scene.events.off('prerender', this.push, this);
      scene.events.off('render', this.pop, this);
    });
  }

  /** 毎フレーム: カメラの論理のズーム・実秒 */
  update(zoom: number, dt: number): void {
    this.cover(++this.tick % COVER_EVERY === 0 || this.tick <= COVER_FIRST, dt);
    const k = viewLabelScale(zoom);
    if (k === this.k) return;
    if (this.k === 1) for (const c of this.scene.children.list) if (c.type === 'Text' && c.name !== VIEW_FIXED_NAME && c.name !== VIEW_SLIDE_NAME) this.texts.push(c as Txt);
    this.k = k;
    for (let i = 0; i < this.texts.length; i++) this.texts[i]!.setScale(k);
    if (k === 1) this.texts.length = 0;
  }

  private cover(all: boolean, dt: number): void {
    const cam = this.scene.cameras.main;
    if (cam.worldView.width <= 0) return; // まだ 1 度も描いていない
    const { live } = this;
    if (all) {
      const { list } = this.scene.children;
      live.length = 0;
      for (let i = 0; i < list.length; i++) if (list[i]!.type === 'Text' && (list[i] as Txt).visible) live.push(list[i] as Txt);
    }
    const room = (this.scene.registry.get(REGISTRY_KEY_HUD_ROOM) as HudRoom | undefined) ?? HUD_ROOM_FULL;
    for (let i = 0; i < live.length; i++) {
      const c = live[i]!;
      if (!c.active || !c.visible) continue;
      let s = STATES.get(c);
      const first = s === undefined;
      if (s === undefined) STATES.set(c, (s = { f: 1, hid: false, px: 0, to: 0, up: false, on: false, a: 1, x: 0, y: 0 }));
      if (all || s.to !== 0) this.judge(c, s, room, cam);
      if (s.f <= 0) s.px = s.hid ? (s.to = 0) : s.to;
      const jump = Math.abs(s.to - s.px) > JUMP_PX;
      if (jump && !s.hid && !first) s.f = 0;
      s.px = jump || first ? s.to : s.px + (s.to - s.px) * Math.min(1, dt * EASE);
      s.f = first ? (s.hid ? 0 : 1) : s.hid ? Math.max(0, s.f - dt / FADE_S) : Math.min(1, s.f + dt / FADE_S);
      const gone = s.f <= 0;
      if (gone !== ((c.cameraFilter & cam.id) !== 0)) c.cameraFilter = gone ? c.cameraFilter | cam.id : c.cameraFilter & ~cam.id;
    }
  }

  /** 字の箱を論理画面へ写し、隠すか・横へ滑るか・上へ回るかを決める */
  private judge(c: Txt, s: LabelState, room: HudRoom, cam: Phaser.Cameras.Scene2D.Camera): void {
    const k = cam.zoom / RENDER_SCALE;
    const w = c.displayWidth * k;
    const h = c.displayHeight * k;
    if (w < 1) return; // 全景で縮めた字
    const x = (c.x - cam.worldView.x) * k - SCREEN_BLEED.x - w * c.originX; // worldView は切り欠きの帯の左端から始まる
    let y = (c.y - cam.worldView.y) * k - h * c.originY;
    const W = GAME_WIDTH;
    if (c.name === VIEW_FLIP_NAME) {
      const above = y - 2 * ESCORT_LABEL_OFFSET_M * k - h;
      const foot = y + h > GAME_HEIGHT - (s.up ? FOOT.back : FOOT.out);
      s.up = foot || (hudCover(x, y, x + w, y + h, W, room) > (s.up ? HUD_COVER.show : HUD_COVER.hide) && hudCover(x, above, x + w, above + h, W, room) <= HUD_COVER.show);
      if (s.up) y = above;
    }
    let dx = 0;
    if (c.name === VIEW_SLIDE_NAME) {
      dx = slideClear(x, y, x + w, y + h, W, room, s.to);
      if (!Number.isNaN(dx)) s.to = dx; // よける所が無い時は、今の所のまま薄れて消える
    }
    const mid = x + w / 2 + s.to;
    const cut = h * (s.hid ? CUT.show : CUT.hide);
    s.hid = Number.isNaN(dx) || mid < 0 || mid > W || y < -cut || y + h > GAME_HEIGHT + cut || (dx === 0 && hudCover(x, y, x + w, y + h, W, room) > (s.hid ? HUD_COVER.show : HUD_COVER.hide));
  }

  /** 描く直前: 薄れ・滑り・上へ回る分を足す */
  private push(): void {
    const k = this.scene.cameras.main.zoom / RENDER_SCALE;
    for (let i = 0; i < this.live.length; i++) {
      const c = this.live[i]!;
      const s = STATES.get(c);
      if (s === undefined || !c.active || s.f <= 0 || (s.f >= 1 && s.px === 0 && !s.up)) continue;
      s.on = true;
      s.a = c.alpha;
      s.x = c.x;
      s.y = c.y;
      if (s.f < 1) c.alpha = s.a * s.f;
      c.x = s.x + s.px / k;
      c.y = s.y + labelShiftY(c);
    }
  }
  /** 描いた直後: 元へ戻す */
  private pop(): void {
    for (let i = 0; i < this.live.length; i++) {
      const c = this.live[i]!;
      const s = STATES.get(c);
      if (s === undefined || !s.on) continue;
      s.on = false;
      c.alpha = s.a;
      c.x = s.x;
      c.y = s.y;
    }
  }
}
