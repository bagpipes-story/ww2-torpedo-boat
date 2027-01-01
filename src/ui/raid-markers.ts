// 殴り込みモード（v0.10.1 S1a）の画面の縁の印（ui/edge-marker）: 旗艦の赤い星（沈み始めるまで。距離つき）と、乗っていない乗れる隊の青い番号（隊長艇。距離は出さない）。
// 画面の点はカメラの本当の中心とズーム（scenes/raid-scene の RaidCamView）から・距離は乗っている隊の隊長艇（systems/raid-battle の anchor）から。
// 置き場は ui/marker-field（v0.13.20）: 旗艦 → ［切替］で移る先の隊 → ほかの隊 の順に良い所を取り、空いた所が無い隊は出ない。自艇の反対側へは回らない（v0.10.3 IP2 の並べ直しは、「隊 3」が
// 自艇の反対側で逆を指すことがあったのでやめた）。
// v0.13.9: 水上機母艦の追加装備「魚雷艇の誘導」で旗艦が照らされている間（systems/raid-star-view の金色の光と同じ長さ）は旗艦の印も金色に＝突撃の好機が画面の外でも分かる（見た目だけ）。
import type Phaser from 'phaser';
import { TEXTURE_KEYS } from '../config/game-config';
import type { CameraView } from '../config/view-config';
import { RAID_CALL_MARK } from '../config/raid-art-config';
import { HOME_MARKER_DISTANCE_STEP_M, TARGET_MARKER_DISTANCE_STEP_M } from '../config/ui-config';
import { raidLeaderOf, raidNextSquad } from '../core/raid-manual';
import { RAID_FLAGSHIP } from '../core/raid-types';
import type { RaidBattle } from '../systems/raid-battle';
import { EdgeMarker, HULL_OUT, SMALL_OUT } from './edge-marker';
import { isEn } from '../i18n/lang';
import { RAID_MARK_EN } from '../i18n/en/raid';

/** ［切替］で移る先でない隊の印の倍（7 つ並んでも静かに） */
const OTHER_K = 0.8;

/** 端の印の見方（scenes/raid-scene の RaidCamView）: 艇首・論理ズーム・カメラの本当の真ん中（view。乗り換えの直後の追いかけの間も画面の点が合う） */
export interface RaidMarkerCam {
  readonly headingDeg: number;
  readonly cameraZoom: number;
  readonly view?: CameraView;
}

export class RaidMarkers {
  private readonly flag: EdgeMarker;
  private readonly squads: EdgeMarker[] = [];
  /** 魚雷艇の誘導で照らした数の覚え（増えた時に終わりの世界の秒を取る。持っていない夜はずっと 0） */
  private calls = 0;
  private callUntilS = -Infinity;

  constructor(scene: Phaser.Scene, private readonly b: RaidBattle, private readonly cam: RaidMarkerCam) {
    this.flag = new EdgeMarker(scene, { sign: 'star', textureKey: TEXTURE_KEYS.targetMarker, labelPrefix: isEn() ? RAID_MARK_EN.flagship : '旗艦', stepM: TARGET_MARKER_DISTANCE_STEP_M, roundUp: true, hideMargin: HULL_OUT });
    for (let i = 0; i < b.w.squads.length; i++) {
      const m = new EdgeMarker(scene, { sign: 'boat', num: i + 1, textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: isEn() ? RAID_MARK_EN.squad(i + 1) : `第${i + 1}隊`, stepM: HOME_MARKER_DISTANCE_STEP_M, roundUp: true, hideMargin: SMALL_OUT, hideInPano: true }); // 全景では隊の番号（systems/raid-boats-view）で足りる
      m.showM = false;
      this.squads.push(m);
    }
  }

  /**
   * 毎フレーム（避ける箱を並べた後）。渡すのは乗っている隊の隊長艇（systems/raid-battle の anchor）からの位置。runS は旗艦に魚雷が着くまでの秒（NaN は無し）
   */
  refresh(runS = NaN): void {
    const { b, cam: c } = this;
    const { w, anchor: a } = b;
    const f = w.ships[RAID_FLAGSHIP]!;
    if (w.cats !== null && w.cats.flagCalls !== this.calls) {
      this.calls = w.cats.flagCalls;
      this.callUntilS = f.distractUntilS;
    }
    this.flag.setHighlight(this.callUntilS > w.nowS ? RAID_CALL_MARK : null);
    this.flag.runS = runS;
    this.flag.refresh(f.state.x - a.x, f.state.y - a.y, !f.sinking, c);
    const next = raidNextSquad(w, b.boarded);
    for (let i = 0; i < this.squads.length; i++) this.squads[i]!.size = i === next ? 1 : OTHER_K;
    if (next >= 0) this.squad(next);
    for (let i = 0; i < this.squads.length; i++) if (i !== next) this.squad(i);
  }

  private squad(i: number): void {
    const { b, cam: c } = this;
    const m = this.squads[i]!;
    const lead = i === b.boarded ? null : raidLeaderOf(b.w.squads[i]!);
    if (lead === null) m.refresh(NaN, NaN, false, c);
    else m.refresh(lead.state.x - b.anchor.x, lead.state.y - b.anchor.y, true, c);
  }

  /** 旗艦に魚雷が当たった: 印が縁に出ていれば金に光る */
  strike(): void {
    this.flag.flash();
  }

  /** 隠す（夜の決着の後。以後は refresh を呼ばない） */
  hide(): void {
    this.flag.refresh(NaN, NaN, false, this.cam);
    for (const m of this.squads) m.refresh(NaN, NaN, false, this.cam);
  }

  destroy(): void {
    this.flag.destroy();
    for (const m of this.squads) m.destroy();
  }
}
