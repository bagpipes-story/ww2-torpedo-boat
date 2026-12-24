// ストアの「艇の装備」のタブ＝艤装の桟橋（v0.13.7。ユーザーの要望 2026-12-23「ストアと殴り込みのストアもプロの凄腕ゲームクリエイターとして改良して欲しいです。ストアの装備は今後増える可能性があります。」）:
// 右に夜の桟橋の艇と吊り（ui/store-gear-stage）、左に説明の列（ui/store-info）と効く任務・積める艇（ui/store-gear-facts）、下に種類の帯（ui/store-rail）と札の帯（ui/store-gear-strip）。
// 札は品が何件でも同じ形（9 でも 30 でも）。番号は表の順（entries と同じ）で、札の並びだけが種類の順。絵は後から来る（1 コマに 1 仕事）＝字とボタンはすぐ出る。
// 交換の瞬間は registry の STORE_GEAR_FX_KEY を作る時に 1 回読んで消す（シーンが保存できた時だけ置く）。
import Phaser from 'phaser';
import { ensureBoat, ensureThumb, StoreArtQueue } from '../assets/store-art-queue';
import { STORE_CATEGORY, STORE_CATS, STORE_CAT_JA, storeCatIndex, storeMissionNoJa, storeShownBoat, type StoreCat } from '../config/store-gear-config';
import { GEAR_BODY, GEAR_SWIPE, STAGE_COL, STORE_GEAR_FX_KEY, gearGeo, type GearGeo } from '../config/store-stage-config';
import type { StoreItem } from '../core/store';
import { gearBuyable, nextGear, railPick } from '../core/store-next';
import { stripGeo, stripOrder } from '../core/store-strip';
import { STORE_SHORT_EN } from '../i18n/en/store';
import { STORE_STAGE_EN } from '../i18n/en/store-stage';
import { isEn } from '../i18n/lang';
import { storeEntryState } from './store-entries';
import { storeEntryStateEn } from './store-entries-en';
import { storeGains, storeGearMissions } from './store-gains';
import { storeGainsEn } from './store-gains-en';
import { StoreGearCard, type GearCardKind } from './store-gear-card';
import { StoreGearFacts } from './store-gear-facts';
import { gearArtId, StoreGearStage, type GearFx } from './store-gear-stage';
import { StoreGearStrip } from './store-gear-strip';
import type { StoreInfo } from './store-info';
import { storeMissionText } from './store-info-layout';
import { storeFlash } from './store-moment';
import { StoreRail, type RailCount } from './store-rail';
import { storeHintLines } from './store-scene-parts';
import type { StoreShell } from './store-shell';
import type { StoreHost, StoreTabView } from './store-view';

export class StoreGearView implements StoreTabView {
  readonly cards: StoreGearCard[] = [];
  /** 種類ごとに前に選んだ品（作り直しへ渡す） */
  readonly last: Partial<Record<StoreCat, number>>;
  readonly rail: StoreRail;
  readonly strip: StoreGearStrip;
  private readonly g: GearGeo;
  private readonly items: readonly StoreItem[];
  /** 札の並び（表の番号） */
  private readonly order: readonly number[];
  /** 次の目標の品（無ければ −1） */
  private readonly next: number;
  /** 任務の id → 任務の選択画面の番号 */
  private readonly nos: ReadonlyMap<string, number>;
  private readonly facts: StoreGearFacts;
  private readonly queue: StoreArtQueue;
  private stage?: StoreGearStage;
  private sel = -1;
  /** 次の show で種類の頭の札を左端へ送る（画面を開いた時と種類のボタン。札・絵の払い・作り直しは最小の動き） */
  private toHead: boolean;
  /** 絵の上に触れた指と x（別の指が離れても払いにしない） */
  private swipeX = NaN;
  private swipeId = -1;

  constructor(private readonly host: StoreHost, private readonly shell: StoreShell, private readonly info: StoreInfo, last: Partial<Record<StoreCat, number>> = {}) {
    const { scene, width: W, state, entries } = host;
    this.g = gearGeo(W);
    this.items = entries.map((e) => e.item!);
    this.order = stripOrder(this.items.map(storeCatIndex), this.items.map((it) => it.reward));
    // 今の点で交換できる品があれば、値段の琥珀の帯が「今できる事」を言っている＝「次」は貯めている間だけ
    this.next = this.items.some((it) => gearBuyable(state, it)) ? -1 : nextGear(this.items, state.owned);
    this.nos = new Map(storeGearMissions(host.data).map((m) => [m.id, m.no]));
    this.last = { ...last };
    this.toHead = Object.keys(last).length === 0; // 作り直しは必ず前の札を渡す
    this.queue = new StoreArtQueue(scene);
    const { w } = stripGeo(W, this.items.length);
    this.items.forEach((_, i) => this.cards.push(this.card(i, w)));
    this.strip = new StoreGearStrip(scene, W, this.order.map((i) => this.cards[i]!), host.first, (k) => host.pick(this.order[k]!));
    this.rail = new StoreRail(scene, W, this.counts(), (cat) => this.toCat(cat));
    this.facts = new StoreGearFacts(scene, host.data, this.g, W, this.items[0]!, storeHintLines(host.data, 'gear')[0]!);
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.swipeDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.swipeUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.swipeUp, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.sway, this);
  }

  // ---- 約束（ui/store-view） ----
  show(i: number): void {
    const it = this.items[i];
    if (!it) return;
    const first = this.sel < 0;
    this.sel = i;
    const cat = STORE_CATEGORY[it.effect.kind];
    this.last[cat] = i;
    this.words(i, cat);
    this.rail.show(cat);
    this.strip.select(this.order.indexOf(i), first, this.toHead ? this.order.findIndex((k) => STORE_CATEGORY[this.items[k]!.effect.kind] === cat) : undefined);
    this.toHead = false;
    if (first) this.open();
    else this.stage?.aim(i);
  }

  preview(price: number): void {
    this.stage?.arm(price >= 0);
  }

  scroll(): number {
    return this.strip.scroll();
  }

  /** 艇の下の一言（保存できなかった一言が出ている間は隠す） */
  captions(v: boolean): void {
    this.facts.captions(v);
  }

  destroy(): void {
    const { scene } = this.host;
    scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.swipeDown, this);
    scene.input.off(Phaser.Input.Events.POINTER_UP, this.swipeUp, this);
    scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.swipeUp, this);
    scene.events.off(Phaser.Scenes.Events.UPDATE, this.sway, this);
    this.queue.destroy();
    this.strip.destroy();
    this.rail.destroy();
    this.facts.destroy();
    this.stage?.destroy();
    this.cards.length = 0;
  }

  /** 初めの絵を頼む: 桟橋・艇・吊りの品 → 見える札 → 効く任務 → 残りの札 → ほかの艇（選び替えた時に待たない） */
  private open(): void {
    const { scene, state } = this.host;
    const v = scene.registry.get(STORE_GEAR_FX_KEY) as GearFx | undefined;
    const fx = v && v.id === this.items[this.sel]?.id ? v : null;
    if (v) scene.registry.remove(STORE_GEAR_FX_KEY);
    this.stage = new StoreGearStage(this.host, this.g, this.items, this.queue, this.sel, fx, (i) => storeFlash(scene, this.cards[i]!.box));
    if (fx && fx.price > 0) this.shell.spend(state.points + fx.price, fx.price);
    const first = this.strip.scroll();
    const seen = this.order.slice(first, first + this.strip.geo.k);
    const thumb = (i: number): void => {
      const id = gearArtId(this.items[i]!);
      this.queue.want(ensureThumb(scene, id), (fresh) => this.cards[i]?.art(`thumb-${id}`, fresh));
    };
    seen.forEach(thumb);
    this.facts.request(this.queue);
    this.order.filter((i) => !seen.includes(i)).forEach(thumb);
    for (const type of new Set(this.items.map(storeShownBoat))) this.queue.want(ensureBoat(scene, type), () => undefined);
  }

  // ---- 札・種類・説明 ----
  private card(i: number, w: number): StoreGearCard {
    const { scene, state: s, entries, progress } = this.host;
    const e = entries[i]!;
    const it = this.items[i]!;
    const st = isEn() ? storeEntryStateEn(s, e, progress) : storeEntryState(s, e, progress);
    const own = s.owned.includes(it.id);
    const kind: GearCardKind = own ? (s.off.includes(it.id) ? 'off' : 'on') : it.reward ? 'reward' : gearBuyable(s, it) ? 'can' : 'short';
    const name = isEn() ? (STORE_SHORT_EN[it.id] ?? e.nameJa) : it.shortJa;
    return new StoreGearCard(scene, { id: it.id, name, kind, text: st.text, ratio: Math.min(1, s.points / Math.max(1, it.price)), done: progress.done, total: progress.total, next: i === this.next, w });
  }

  private counts(): Record<StoreCat, RailCount> {
    const { state: s } = this.host;
    const of = (cat: StoreCat): RailCount => {
      const mine = this.items.filter((it) => STORE_CATEGORY[it.effect.kind] === cat);
      return { owned: mine.filter((it) => s.owned.includes(it.id)).length, total: mine.length, hot: mine.some((it) => gearBuyable(s, it)) };
    };
    return Object.fromEntries(STORE_CATS.map((c) => [c, of(c)])) as Record<StoreCat, RailCount>;
  }

  /** 種類のボタン: その種類で前に選んだ品 → 次の目標 → 最初の品（絞り込みではない）。帯は種類の頭から見せる */
  private toCat(cat: StoreCat): void {
    const members = this.order.filter((i) => STORE_CATEGORY[this.items[i]!.effect.kind] === cat);
    const i = railPick(this.items, members, this.last[cat], this.host.state.owned);
    if (i < 0) return;
    this.toHead = true;
    this.host.pick(i);
  }

  private words(i: number, cat: StoreCat): void {
    const { data, state: s, entries } = this.host;
    const e = entries[i]!;
    const it = this.items[i]!;
    const own = s.owned.includes(it.id);
    const on = own && !s.off.includes(it.id);
    this.info.show({
      meta: isEn() ? STORE_STAGE_EN.cat[cat] : STORE_CAT_JA[cat], glyph: cat, next: i === this.next, name: e.nameJa,
      stats: isEn() ? storeGainsEn(data, it) : storeGains(data, it), accent: on ? STAGE_COL.gainOn : STAGE_COL.gain, text: storeMissionText(e.descJa, this.nos, isEn() ? STORE_STAGE_EN.missionNo : storeMissionNoJa), textY: GEAR_BODY.y, textH: GEAR_BODY.bottom - GEAR_BODY.y,
      ...(it.reward && !own ? { warn: e.subJa, warnColor: STAGE_COL.gold } : {}),
    });
    this.facts.show(it, storeShownBoat(it), on);
  }

  private sway(time: number): void {
    this.stage?.sway(time);
  }

  // ---- 絵の上を横に払うと前・次の品（任務の選択画面と同じ） ----
  private swipeDown(p: Phaser.Input.Pointer, over: readonly unknown[]): void {
    if (!Number.isNaN(this.swipeX)) return; // 2 本目の指
    this.swipeId = p.id;
    this.swipeX = over.length === 0 && p.worldX >= this.g.heroX && p.worldY >= GEAR_SWIPE.y0 && p.worldY <= GEAR_SWIPE.y1 ? p.worldX : NaN;
  }
  private swipeUp(p: Phaser.Input.Pointer): void {
    if (p.id !== this.swipeId) return;
    const dx = p.worldX - this.swipeX;
    this.swipeX = NaN;
    if (!(Math.abs(dx) >= GEAR_SWIPE.min) || p.wasCanceled) return;
    const i = this.order[this.order.indexOf(this.sel) + (dx < 0 ? 1 : -1)];
    if (i !== undefined) this.host.pick(i);
  }
}
