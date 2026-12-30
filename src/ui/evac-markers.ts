// 空襲下の退避（v0.6.11 S5。jp_03。spec-v0611-r2 §10.4・§11 の L4・L8）の印: 地図の上（Mission のシーン）の輪と字、画面の端（Hud のシーン）の矢印。
// - EvacMarks（systems/evac-flights の buildEvac が作り、世界のフレームの絵で毎フレーム）: 隠れ場所の輪（Boot の tex-evac-ring。満杯は薄く）と札「西の壕 空き 3/3」（4 つ。空きが変わったときだけ）、
//   操作中の隊の白い輪 1・狙われた隊の赤い輪（隊ごとに 1 つ＝6。点滅は tween なしで世界の秒から濃さ）・見つかった陰の黄の輪（陰ごと）、隊の番号「1」〜「6」（隊長艇の上。位置は毎フレーム、
//   色と字は見え方が変わったときだけ＝灰 停泊・白 走る・暗い緑 隠れた・黄 見つかった・赤 狙われている・灰の × 全滅、操作中は太字）。字はズームが変わった時だけ setScale(1/zoom)
//   （見張り 0.5 でも画面上 EVAC_NUMBER_PX）。Text は番号 6 ＋ 札 4 ＋ レールの札（壕ごと 3）＝13。
//   v0.6.11 IP1 の U9: 壕で上げている隊がある間だけ、その壕の口の下（陸）に「2隻目 45%」（レールの上の艇の番目と進み＝core/evac-shelter の evacHaulPct。整数の % が変わったときだけ setText）。
// - EvacEdgeMarkers（ui/hud-markers が evac の任務だけ作る。帰投の印は出さない＝r2 L8）: 画面の外の狙われた隊（操作中の隊を除く）へ赤い番号の印を EVAC_EDGE_TARGETS 本まで（狙っている間だけ）と、
//   近い空いた隠れ場所への青い壕の印 1 本（距離つき。入っている・上げている・隠れている間は出さない）。
//   画面の点はカメラの本当の中心から（t.evac.camDx/Dy。jp_03 の海は 3,200 × 1,250 m と小さく、カメラが海の縁で止まって自艇が画面の中心から離れる）。「画面の内なら隠す」は本当の画面の矩形。
// §7: 物は constructor だけで作る（Image 4 ＋ 1 ＋ 6 ＋ 陰の数・Text 10・端の矢印 4）。毎フレームは位置と濃さ、字は変わったときだけ。
import Phaser from 'phaser';
import {
  EVAC_CAVE_ROCK_H_M, EVAC_HAUL_LABEL_COLOR, EVAC_HAUL_LABEL_GAP_M, EVAC_HAUL_LABEL_PX, evacCaveMouthY,
  EVAC_CONTROL_TINT, EVAC_EDGE_TARGETS, EVAC_FOUND_TINT, EVAC_GROUP_RING_M, EVAC_LABEL_PX, EVAC_NUMBER_OFFSET_PX, EVAC_NUMBER_PX, EVAC_RING_TEX_RADIUS_UNITS, EVAC_SHELTER_FULL_ALPHA,
  EVAC_SHELTER_RING_ALPHA, EVAC_SHELTER_TINT, EVAC_TARGET_ALPHA_MAX, EVAC_TARGET_ALPHA_MIN, EVAC_TARGET_PULSE_HZ, EVAC_TARGET_TINT,
} from '../config/evac-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { VIEW_FIXED_NAME, VIEW_SLIDE_NAME, ringNumberPx, viewRingFade } from '../config/view-config';
import { HOME_COLOR_TEXT, HOME_MARKER_DISTANCE_STEP_M, PLANE_DISTANCE_STEP_M, hudMarkStyle, hudTextStyle } from '../config/ui-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { G_FOUND, G_GONE, G_HAULING, SHELTER_CAVE, SHELTER_COVER } from '../core/evac-data';
import { evacHaulPct } from '../core/evac-shelter';
import { evacAfloat, evacLeader, type EvacSquadron } from '../core/evac-squadron';
import { EdgeMarker } from './edge-marker';
import { EVAC_NUMBER_COLORS, evacNumberLook } from './evac-lines';
import { EVAC_MARKER_EN, evacGroupNameEn, evacShelterNameEn } from '../i18n/en/evac';
import { isEn } from '../i18n/lang';
import { viewOffX, viewOffY } from './marker-view';

/** 輪の Image の倍率（半径 m へ） */
const ringScale = (radiusM: number): number => radiusM / EVAC_RING_TEX_RADIUS_UNITS / RENDER_SCALE;
/** 狙われた隊の輪は操作中の白い輪の少し外（同じ隊で重なっても両方見える） */
const TARGET_RING_K = 1.18;
/** 見つかった陰の黄の輪は隠れ場所の輪の少し外 */
const FOUND_RING_K = 1.12;
/** 札と輪の縁の間 m */
const LABEL_GAP_M = 6;

export class EvacMarks {
  private readonly shelterRings: Phaser.GameObjects.Image[] = [];
  private readonly shelterLabels: Phaser.GameObjects.Text[] = [];
  /** 陰ごとの黄の輪（壕は null） */
  private readonly foundRings: (Phaser.GameObjects.Image | null)[] = [];
  private readonly targetRings: Phaser.GameObjects.Image[] = [];
  private readonly controlRing: Phaser.GameObjects.Image;
  private readonly numbers: Phaser.GameObjects.Text[] = [];
  /** 壕ごとのレールの札（陰は null）と前回の中身（番目 × 128 ＋ %。出していなければ −1） */
  private readonly haulLabels: (Phaser.GameObjects.Text | null)[] = [];
  private readonly lastHaul: Int32Array;
  /** 前回の空き（札）・見え方（番号）・操作中の隊・ズーム・黄の輪・赤の輪 */
  private readonly lastFree: Int32Array;
  private readonly lastLook: Int8Array;
  private readonly lastFound: Uint8Array;
  private readonly lastTarget: Uint8Array;
  private lastControl = -1;
  private lastZoom = NaN;

  constructor(scene: Phaser.Scene, private readonly sq: EvacSquadron) {
    const p = sq.p;
    const midY = sq.cfg.bounds.height / 2;
    for (let s = 0; s < p.shelters.length; s++) {
      const sh = p.shelters[s]!;
      this.shelterRings.push(scene.add.image(sh.x, sh.y, TEXTURE_KEYS.evacRing).setScale(ringScale(p.shelterRingM)).setTint(EVAC_SHELTER_TINT).setAlpha(EVAC_SHELTER_RING_ALPHA).setDepth(DEPTH.returnRing));
      // 札は海の側（南の岸の壕は輪の上、北の岸の陰は輪の下）
      const above = sh.y > midY;
      this.shelterLabels.push(
        scene.add.text(sh.x, above ? sh.y - p.shelterRingM - LABEL_GAP_M : sh.y + p.shelterRingM + LABEL_GAP_M, '', hudTextStyle(EVAC_LABEL_PX, HOME_COLOR_TEXT)).setOrigin(0.5, above ? 1 : 0).setDepth(DEPTH.impactRing).setName(VIEW_SLIDE_NAME),
      );
      this.haulLabels.push(
        sh.kind === SHELTER_CAVE
          ? scene.add.text(sh.x, evacCaveMouthY(sq.cfg.bounds.height) + EVAC_CAVE_ROCK_H_M / 2 + EVAC_HAUL_LABEL_GAP_M, '', hudMarkStyle(EVAC_HAUL_LABEL_PX, EVAC_HAUL_LABEL_COLOR)).setOrigin(0.5, 0).setDepth(DEPTH.impactRing).setVisible(false).setName(VIEW_FIXED_NAME)
          : null,
      );
      this.foundRings.push(sh.kind === SHELTER_COVER ? scene.add.image(sh.x, sh.y, TEXTURE_KEYS.evacRing).setScale(ringScale(p.shelterRingM * FOUND_RING_K)).setTint(EVAC_FOUND_TINT).setDepth(DEPTH.returnRing).setVisible(false) : null);
    }
    for (let gi = 0; gi < sq.groups.length; gi++) {
      this.targetRings.push(scene.add.image(0, 0, TEXTURE_KEYS.evacRing).setScale(ringScale(EVAC_GROUP_RING_M * TARGET_RING_K)).setTint(EVAC_TARGET_TINT).setDepth(DEPTH.returnRing).setVisible(false));
      this.numbers.push(scene.add.text(0, 0, '', hudTextStyle(EVAC_NUMBER_PX)).setOrigin(0.5, 1).setDepth(DEPTH.impactRing).setName(VIEW_FIXED_NAME));
    }
    this.controlRing = scene.add.image(0, 0, TEXTURE_KEYS.evacRing).setScale(ringScale(EVAC_GROUP_RING_M)).setTint(EVAC_CONTROL_TINT).setDepth(DEPTH.returnRing);
    this.lastFree = new Int32Array(p.shelters.length).fill(-1);
    this.lastHaul = new Int32Array(p.shelters.length).fill(-1);
    this.lastLook = new Int8Array(sq.groups.length).fill(-1);
    this.lastFound = new Uint8Array(p.shelters.length);
    this.lastTarget = new Uint8Array(sq.groups.length);
  }

  /** 毎フレーム（世界のフレームの絵）。nowS は世界の時計（赤い輪の点滅）、zoom は論理ズーム（カメラのズーム ÷ RENDER_SCALE） */
  update(nowS: number, zoom: number): void {
    const sq = this.sq;
    const p = sq.p;
    const zoomed = zoom !== this.lastZoom;
    if (zoomed) {
      this.lastZoom = zoom;
      for (const tx of this.numbers) tx.setScale(1 / zoom);
      for (const tx of this.shelterLabels) tx.setScale(1 / zoom);
      for (const tx of this.haulLabels) tx?.setScale(1 / zoom);
      this.controlRing.setAlpha(viewRingFade(zoom));
    }
    this.updateHaul();
    // 隠れ場所の札と輪（空き＝枠 − 取られた枠。操作中の隊が入れない＝空きが隊の隻数より少なければ薄く）
    const need = evacAfloat(sq.groups[sq.control]!);
    for (let s = 0; s < p.shelters.length; s++) {
      const free = p.shelters[s]!.slots - sq.shelterUsed[s]!;
      const key = free * 8 + Math.min(7, need);
      if (key !== this.lastFree[s]) {
        this.lastFree[s] = key;
        this.shelterLabels[s]!.setText(isEn() ? EVAC_MARKER_EN.shelter(evacShelterNameEn(p.shelters[s]!.labelJa), free, p.shelters[s]!.slots) : `${p.shelters[s]!.labelJa} 空き ${free}/${p.shelters[s]!.slots}`);
        this.shelterRings[s]!.setAlpha(free >= need ? EVAC_SHELTER_RING_ALPHA : EVAC_SHELTER_FULL_ALPHA);
      }
      this.lastFound[s] = 0;
    }
    // 隊の番号・狙われた隊の赤い輪・見つかった陰
    const pulse = EVAC_TARGET_ALPHA_MIN + (EVAC_TARGET_ALPHA_MAX - EVAC_TARGET_ALPHA_MIN) * (0.5 + 0.5 * Math.cos(2 * Math.PI * EVAC_TARGET_PULSE_HZ * nowS));
    for (let gi = 0; gi < sq.groups.length; gi++) {
      const g = sq.groups[gi]!;
      const lead = evacLeader(g);
      const at = lead ? lead.state : g.boats[0]!.state;
      const targeted = sq.targeted[gi] !== 0 && lead !== null;
      const look = evacNumberLook(g.phase, targeted) + (gi === sq.control ? 8 : 0);
      const tx = this.numbers[gi]!;
      if (look !== this.lastLook[gi]) {
        this.lastLook[gi] = look;
        tx.setText(g.phase === G_GONE ? '×' : String(gi + 1)).setColor(EVAC_NUMBER_COLORS[look & 7]!).setFontStyle(gi === sq.control ? 'bold' : '');
      }
      const ringM = targeted ? EVAC_GROUP_RING_M * TARGET_RING_K : gi === sq.control ? EVAC_GROUP_RING_M : 0;
      tx.setPosition(at.x, at.y - ringNumberPx(ringM * zoom, EVAC_NUMBER_OFFSET_PX, EVAC_NUMBER_PX) / zoom); // 輪の線が番号に掛からない
      const ring = this.targetRings[gi]!;
      if ((targeted ? 1 : 0) !== this.lastTarget[gi]) {
        this.lastTarget[gi] = targeted ? 1 : 0;
        ring.setVisible(targeted);
      }
      if (targeted) ring.setPosition(at.x, at.y).setAlpha(pulse);
      if (g.phase === G_FOUND && g.shelter >= 0) this.lastFound[g.shelter] = 1;
      if (gi === sq.control && g.foundCover >= 0) this.lastFound[g.foundCover] = 1;
    }
    for (let s = 0; s < p.shelters.length; s++) {
      const fr = this.foundRings[s];
      if (fr && fr.visible !== (this.lastFound[s] === 1)) fr.setVisible(this.lastFound[s] === 1);
    }
    // 操作中の隊の白い輪（全滅の後の自動の切替で隊が替わる）
    const cl = evacLeader(sq.groups[sq.control]!);
    if (sq.control !== this.lastControl) {
      this.lastControl = sq.control;
      this.controlRing.setVisible(cl !== null);
    }
    if (cl) this.controlRing.setPosition(cl.state.x, cl.state.y);
  }

  /** レールの札（壕で上げている隊がある壕だけ。中身が変わったときだけ setText・出し入れ） */
  private updateHaul(): void {
    const sq = this.sq;
    for (let s = 0; s < this.haulLabels.length; s++) {
      const tx = this.haulLabels[s];
      if (!tx) continue;
      let key = -1;
      for (let gi = 0; gi < sq.groups.length && key < 0; gi++) {
        const g = sq.groups[gi]!;
        if (g.phase !== G_HAULING || g.shelter !== s) continue;
        const pct = evacHaulPct(g, sq.p.haulS);
        if (pct < 0) continue;
        let up = 0;
        for (let k = 0; k < g.boats.length; k++) if (g.boats[k]!.up && !g.boats[k]!.sunk) up++;
        key = (up + 1) * 128 + pct;
      }
      if (key === this.lastHaul[s]) continue;
      this.lastHaul[s] = key;
      if (key < 0) tx.setVisible(false);
      else tx.setText(isEn() ? EVAC_MARKER_EN.haul(key >> 7, key & 127) : `${key >> 7}隻目 ${key & 127}%`).setVisible(true);
    }
  }

  destroy(): void {
    for (const o of this.haulLabels) o?.destroy();
    for (const o of this.shelterRings) o.destroy();
    for (const o of this.shelterLabels) o.destroy();
    for (const o of this.foundRings) o?.destroy();
    for (const o of this.targetRings) o.destroy();
    for (const o of this.numbers) o.destroy();
    this.controlRing.destroy();
  }
}

/** 狙われた隊（操作中の隊を除く）の赤い番号と、近い空いた隠れ場所の青い壕（距離つき）。置き場は ui/marker-field＝壕が先（自分の行き先）、狙われた隊は番号の順 */
export class EvacEdgeMarkers {
  private readonly targets: EdgeMarker[] = [];
  private readonly shelter: EdgeMarker;

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < EVAC_EDGE_TARGETS; i++) {
      const m = new EdgeMarker(scene, { sign: 'boat', num: 0, textureKey: TEXTURE_KEYS.targetMarker, labelPrefix: '', stepM: PLANE_DISTANCE_STEP_M, roundUp: true, hideMargin: 0 });
      m.showM = false;
      this.targets.push(m);
    }
    this.shelter = new EdgeMarker(scene, { sign: 'cave', textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: '', stepM: HOME_MARKER_DISTANCE_STEP_M, roundUp: true, hideMargin: 0, hideInPano: true });
  }

  /** 毎フレーム（ui/hud-markers の refresh から） */
  refresh(t: BoatTelemetry): void {
    const e = t.evac;
    // EdgeMarker は「自艇＋見越し」を画面の中心とみなす（sx = (dx − sin(h) × 見越し) × zoom）。カメラの本当の中心へ置き直すずれ（無ければ 0＝今までの見方）
    const ox = Number.isNaN(e.camDx) ? 0 : e.camDx - viewOffX(t);
    const oy = Number.isNaN(e.camDy) ? 0 : e.camDy - viewOffY(t);
    if (e.near >= 0) this.shelter.setPrefix(isEn() ? evacShelterNameEn(e.shelterLabels[e.near] ?? '') : (e.shelterLabels[e.near] ?? ''));
    this.shelter.refresh(e.nearDx - ox, e.nearDy - oy, e.near >= 0 && !Number.isNaN(e.nearDx), t, e.nearEdgeM);
    let k = 0;
    for (let gi = 0; gi < e.groupDx.length && k < this.targets.length; gi++) {
      if ((e.targetedMask & (1 << gi)) === 0 || gi === e.control || Number.isNaN(e.groupDx[gi]!)) continue;
      const m = this.targets[k++]!;
      m.setPrefix(isEn() ? evacGroupNameEn(e.groupLabels[gi] ?? '') : (e.groupLabels[gi] ?? ''));
      m.setNum(gi + 1);
      m.refresh(e.groupDx[gi]! - ox, e.groupDy[gi]! - oy, true, t, undefined, true, ox, oy);
    }
    for (; k < this.targets.length; k++) this.targets[k]!.refresh(NaN, NaN, false, t);
  }

  destroy(): void {
    for (const m of this.targets) m.destroy();
    this.shelter.destroy();
  }
}
