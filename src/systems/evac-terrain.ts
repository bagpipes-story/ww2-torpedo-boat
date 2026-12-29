// 空襲下の退避（v0.6.11 S4。jp_03）の地形の絵（spec-v0611-r2 §3.1・§11 の r2 L4）: 北の縁 y 0 の外の屋我地島の名（陸の絵は v0.13.17 から systems/land-fx）、南の岸の壕と引き上げの斜路、
// 北の岸の際の陰（崖と暗い海）。起動時 1 回だけ置き、毎フレーム触らない（急いで出撃して絵がまだの時だけ、できるまで grow）。南の岸（本部半島（運天））の名は entities/shallows が mission.coast で描く。隠れ場所の輪と札は S5（ui/evac-markers）。
// v0.6.11 IP1 の U10（ユーザー「レールの画面での描写が線一本で何がなんだかわかりません。もう少し視覚的にレール（ドッグ）であることがわかるように」）: 壕ごとに
// コンクリートの斜路・枕木・2 本のレールが隠れ場所の点の少し海側から陸の岩の口（暗がり）へ入る。海の中の部分は shallows（隠れ場所の輪が上に重なる）、陸の部分と口は landingMark。
// 上げている艇の絵の動きは systems/evac-boats-view、% の札は ui/evac-markers。
// v0.6.11 IP2 の U11（ユーザー「屋我地の陰の方も視覚的に何がなんだかよくわからないので岩などを描画したりしてビジュアルのクオリティを上げてください」）: 陰は張り出した崖・入り江の腕・
// 海の暗い陰・口の外の岩・波・崖の上の木々。v0.13.17 で 3 つとも陸の絵と同じ光の立体に描き直した（assets/evac-terrain-art。形と場所と大きさは同じ）。
// v0.13.17 IP1（ユーザー「運天港のドックもグラフィック改善してください。」）: 壕は 3 つとも違う魚雷艇ドックに描き直した（コンクリートの岸壁・引き上げ斜路・台車・アーチの坑口。assets/evac-dock-*）。坑口の屋根だけは艇の上に重ねる
// 小さい別の 1 枚＝上げた艇は屋根の下の暗がりへ消える。台車は systems/evac-cradles。
// v0.7.0 S4: 陰の絵は同じテクスチャの Image 2 枚に分けて置く（setCrop。陸の側＝岸の線から海へ 8 m までは陸の絵の上 EVAC_COVER_LAND_DEPTH、海の側は今の shallows＝隠れ場所の輪と
// 爆撃進路の線の下）。表示物は陰 2・ドック 3・屋根 3・斜路 3 の 11 枚。
import type Phaser from 'phaser';
import { evacArtReady, evacArts, prepareEvacArt, stepEvacArtPrep, type EvacArt } from '../assets/evac-terrain-art';
import { landReadyOver } from '../assets/land-art';
import { growMissionArt } from '../assets/mission-art';
import { COVER_ARM_INNER_DX_M, COVER_ART_HALF_W_M, COVER_SHADE_RGB } from '../config/evac-art-config';
import { EVAC_ISLAND_LABEL_PX, EVAC_ISLAND_LAND_M, EVAC_RAMP_SEA_ALPHA, EVAC_RAMP_SEA_M, EVAC_RAMP_W_M } from '../config/evac-config';
import { APRON_BACK_M, DOCK_ART_HALF_W_M, DOCK_ART_SEA_M, DOCK_COLOR, DOCK_ROOF_DEPTH, DOCKS, PORTAL, QUAY_COPE_M, QUAY_FRONT_M, TRACK } from '../config/evac-dock-art-config';
import type { EvacSetup } from '../config/evac-mission-data';
import { DEPTH } from '../config/game-config';
import { landLabelStyle } from '../config/land-label-config';
import { EVAC_COVER_CUT_M, EVAC_COVER_LAND_DEPTH } from '../config/sea-art-config';
import { SHELTER_CAVE } from '../core/evac-data';
import { evacIslandEn } from '../i18n/en/evac';
import { isEn } from '../i18n/lang';

/** 急いで出撃して絵がまだの時: 任務の開始に続けて作る ms・できた絵が浮かぶ ms */
const START_MS = 120;
const FADE_MS = 300;
/** 絵ができるまでの印の崖の輪郭（左の半分。右は鏡）: [外へ m, 岸の線から奥へ m, 岸壁の端からか（偽なら坑口の真ん中から）] */
const SKETCH_ROCK: readonly (readonly [number, number, boolean])[] = [
  [0, QUAY_FRONT_M, true], [9, -2, true], [17, 4, true], [24, 13, true], [26, 21, true], [13, 27, true], [1, 31, true], [58, 36, false], [47, 44, false], [38, 53, false], [27, 59, false], [12, 63, false],
];
/** 海の側の絵の深さ: 隠れ場所の輪（shallows）のすぐ下（後から置いた絵が輪に重ならない） */
const SEA_DEPTH = DEPTH.shallows - 0.01;

export class EvacTerrain {
  private readonly label: Phaser.GameObjects.Text;
  private readonly art: Phaser.GameObjects.Image[] = [];
  /** まだ置いていない絵と深さ（ふつうは出撃準備の画面で全部できていて空）・浮かんでいる途中の絵 */
  private readonly todo: { readonly a: EvacArt; readonly put: (a: EvacArt) => void }[] = [];
  /** wait は後ろの陸の絵 [北の岸か, 左の x, 右の x]（焼けるまで待つ＝平らな塗りの上に、口のまわりの茂みだけが浮いて見えない）。海の中の斜路は待たない */
  private readonly rising: { readonly img: Phaser.GameObjects.Image; wait: readonly [boolean, number, number] | null }[] = [];
  /** 印の崖の輪郭 */
  private readonly rock = Array.from({ length: SKETCH_ROCK.length * 2 }, () => ({ x: 0, y: 0 }));
  /** 絵ができるまでの印（壕の口・斜路・崖の下の暗い海）＝隠れられる所がいつも分かる */
  private rough: Phaser.GameObjects.Graphics | null = null;

  constructor(private readonly scene: Phaser.Scene, ev: EvacSetup, bounds: { readonly width: number; readonly height: number }, eyeX: number) {
    const { covers, docks, roofs, slips } = evacArts(ev.params.shelters, bounds.height);
    for (const [list, depth, w] of [[docks, DEPTH.landingMark, DOCK_ART_HALF_W_M * 2], [roofs, DOCK_ROOF_DEPTH, PORTAL.roofHalfW * 2]] as const) // 屋根は艇の上（艇は坑口の暗がりへ消える）
      for (const a of list) this.todo.push({ a, put: (q) => void this.image(q, depth, [false, a.place.x, a.place.x + w]) });
    for (const a of slips) this.todo.push({ a, put: (q) => void this.image(q, SEA_DEPTH, null) });
    for (const a of covers) this.todo.push({ a, put: (q) => this.cover(q) });
    this.place();
    if (this.todo.length > 0) {
      prepareEvacArt(scene, ev.params.shelters, bounds.height, eyeX);
      stepEvacArtPrep(scene, START_MS);
      this.place();
    }
    for (const r of this.rising) if (!this.waits(r)) r.img.setAlpha(1); // ふつうは全部がここで出る
    if (this.todo.length > 0 || this.rising.some((r) => r.img.alpha < 1)) {
      this.sketch(ev, bounds.height, !evacArtReady(scene, slips[0]!));
      scene.events.on('update', this.grow, this);
    } else this.rising.length = 0;
    this.label = scene.add.text(bounds.width / 2, -EVAC_ISLAND_LAND_M / 2, isEn() ? evacIslandEn(ev.raid.northShoreLabelJa) : ev.raid.northShoreLabelJa, landLabelStyle(EVAC_ISLAND_LABEL_PX)).setOrigin(0.5).setDepth(DEPTH.shallows);
  }

  /** 後ろの陸がまだか */
  private waits(r: { wait: readonly [boolean, number, number] | null }): boolean {
    if (r.wait && landReadyOver(this.scene, ...r.wait)) r.wait = null;
    return r.wait !== null;
  }
  private image({ place: p }: EvacArt, depth: number, wait: readonly [boolean, number, number] | null): Phaser.GameObjects.Image {
    const img = this.scene.add.image(p.x, p.y, p.key).setOrigin(0, 0).setScale(p.scale).setDepth(depth).setAlpha(0);
    this.art.push(img);
    this.rising.push({ img, wait });
    return img;
  }
  /** 陰の絵を 2 枚（陸の側は陸の絵の上・海の側は輪の下。切れ目は世界の y＝EVAC_COVER_CUT_M） */
  private cover(a: EvacArt): void {
    const over = [true, a.place.x, a.place.x + COVER_ART_HALF_W_M * 2] as const;
    const land = this.image(a, EVAC_COVER_LAND_DEPTH, over), sea = this.image(a, SEA_DEPTH, over);
    const cut = Math.round((EVAC_COVER_CUT_M - a.place.y) / a.place.scale);
    land.setCrop(0, 0, land.width, cut);
    sea.setCrop(0, cut, sea.width, sea.height - cut);
  }
  /** sea は海の中の斜路の絵がまだか */
  private sketch(ev: EvacSetup, h: number, sea: boolean): void {
    const g = (this.rough = this.scene.add.graphics().setDepth(SEA_DEPTH));
    const rgb = ([r, q, b]: readonly [number, number, number]): number => (r << 16) | (q << 8) | b;
    let dock = 0;
    for (const s of ev.params.shelters) {
      if (s.kind !== SHELTER_CAVE) {
        for (let k = 1; k <= 8; k++) g.fillStyle(rgb(COVER_SHADE_RGB), 0.07).fillEllipse(s.x, s.y - 20, COVER_ARM_INNER_DX_M * (1.3 + 0.1 * k), 120 + 12 * k); // 縁はやわらかく
        continue;
      }
      // ドック: 崖と両端の石積み → 岸壁 → 坑口 → 斜路 → 2 本のレール → 口の梁（本物と同じ所と大きさ・明るさは本物の平均くらい）
      const d = DOCKS[dock++ % DOCKS.length]!, y1 = h + PORTAL.lip[0], w = d.x1 - d.x0, apron = rgb([124, 122, 112]);
      for (const [grow, c] of [[2.5, [66, 64, 54]], [0, [116, 113, 100]]] as const) { // 斜めに落ちる両端の石積みと、坑口の後ろへ上がる崖（ふぞろいの縁）
        for (let k = 0; k < SKETCH_ROCK.length; k++) {
          const [q, y, side] = SKETCH_ROCK[k]!, n = SKETCH_ROCK.length;
          for (let m = 0; m < 2; m++) {
            const p = this.rock[m ? 2 * n - 1 - k : k]!, end = m ? d.x1 : d.x0, j = 2.6 * Math.sin(k * 4.7 + d.seed * 2 + m);
            p.x = s.x + (side ? end : 0) + (m ? 1 : -1) * (q + grow + j);
            p.y = h + y + (y > 20 ? grow - 1.4 * j : 0);
          }
        }
        g.fillStyle(rgb(c), 1).fillPoints(this.rock, true);
      }
      g.fillStyle(apron, 1).fillRect(s.x + d.x0, h + QUAY_FRONT_M, w, 34);
      for (const [kind, x, y, , pw = 15, ph = 9] of d.props) if (kind === 'winch' || kind === 'shed') g.fillStyle(rgb(DOCK_COLOR.joint), 1).fillRect(s.x + x - pw / 2 + 1.5, h + y - ph / 2 + 2, pw, ph).fillStyle(rgb(DOCK_COLOR.roof), 1).fillRect(s.x + x - pw / 2, h + y - ph / 2, pw, ph); // 巻き上げ小屋
      g.fillStyle(rgb(DOCK_COLOR.cope), 0.8).fillEllipse(s.x, h + PORTAL.y, (PORTAL.inX + PORTAL.ring) * 2, (PORTAL.inY + PORTAL.ring) * 2).fillRect(s.x + d.x0, h + QUAY_FRONT_M, w, QUAY_COPE_M);
      g.fillStyle(rgb(DOCK_COLOR.dark), 1).fillEllipse(s.x, h + PORTAL.y, PORTAL.inX * 2, PORTAL.inY * 2);
      g.fillStyle(apron, 1).fillRect(s.x + d.x0, h + QUAY_FRONT_M + QUAY_COPE_M, w, y1 - h - QUAY_FRONT_M - QUAY_COPE_M);
      for (const [y, q, a] of [[sea ? s.y - EVAC_RAMP_SEA_M : h - DOCK_ART_SEA_M, h, EVAC_RAMP_SEA_ALPHA], [h, y1, 1]] as const) {
        g.fillStyle(rgb(DOCK_COLOR.bed), a).fillRect(s.x - EVAC_RAMP_W_M / 2, y, EVAC_RAMP_W_M, q - y);
        g.fillStyle(rgb(DOCK_COLOR.head), a);
        for (const x of [-TRACK.gaugeM, TRACK.gaugeM]) g.fillRect(s.x + x - TRACK.headW / 2, y, TRACK.headW, q - y);
      }
      g.fillStyle(rgb(d.portal === 'rock' ? DOCK_COLOR.timber : DOCK_COLOR.cope), 1).fillRect(s.x - PORTAL.inX - PORTAL.ring, y1, (PORTAL.inX + PORTAL.ring) * 2, PORTAL.lip[1] - PORTAL.lip[0]);
    }
  }
  /** できている絵を置く */
  private place(): void {
    for (let i = this.todo.length - 1; i >= 0; i--) {
      const { a, put } = this.todo[i]!;
      if (!evacArtReady(this.scene, a)) continue;
      put(a);
      this.todo.splice(i, 1);
    }
  }
  /** 急いで出撃した時だけ: 残りを少しずつ作り（assets/mission-art。陸と同じコマには重ねない）、できた絵を浮かべる。全部済めば呼ばれない */
  private grow(_time: number, deltaMs: number): void {
    if (this.todo.length > 0) {
      growMissionArt(this.scene);
      this.place();
    }
    let still = false;
    for (let i = 0; i < this.rising.length; i++) {
      const r = this.rising[i]!, { img } = r;
      if (!this.waits(r) && img.alpha < 1) img.setAlpha(Math.min(1, img.alpha + deltaMs / FADE_MS));
      if (img.alpha < 1) still = true;
    }
    if (still || this.todo.length > 0) return;
    this.rough?.destroy();
    this.rough = null;
    this.scene.events.off('update', this.grow, this);
  }

  destroy(): void {
    this.scene.events.off('update', this.grow, this);
    this.label.destroy();
    this.rough?.destroy();
    for (const a of this.art) a.destroy();
  }
}
