// 殴り込みモード（v0.10.1 S1a）の右側のボタン（置き方は任務と同じ config/hud-layout-config の panelLayout）: 右下の角に魚雷（systems/torpedo-button＝タップ 1 本・長押しで 2〜4 本。
// 乗っている隊の戦える艇がみな撃つ＝systems/raid-battle）、その左に機銃（押している間 gunHeld。艦には効かず陽動の閃光の規則で遠くの敵に見つかる＝core/raid-manual の raidManualGun。
// 弾倉の交換は無い＝世界に艇の弾は無い）、右端の縦一列に煙幕（段 1）・見張り（段 3。押している間カメラを引く）・［切替］（段 4＝識別の段。jp_03 と同じ）。
// 消火のボタンは置かない（殴り込みの艇の火は乗員が ai_extinguish_s で消す＝core/raid-squads）。扇の角度のボタンも置かない（扇は data の salvo_spacing_deg）。
// 魚雷の数は乗っている隊の艇 1 隻の残りの一番多い数（長押しの本数の上限＝艇ごとの扇）。§7: 値が変わった時だけ字と濃さを書く。
// v0.11.0 S6: 英語のボタンの字は任務と同じ語（i18n/en/hud の Gun Hold・Smoke・Lookout・Switch）。［切替］は「Switch / Sq 2」「Switch / Auto」（i18n/en/raid）。
import type Phaser from 'phaser';
import { GUN_BUTTON_FONT_PX, GUN_BUTTON_SCALE, GUN_FIRING_ALPHA } from '../config/arms-config';
import { GAME_WIDTH, TEXTURE_KEYS } from '../config/game-config';
import { R_SKILL, SKILL_FONT_PX, panelLayout, type PanelLayout } from '../config/hud-layout-config';
import { GUN_BUTTON_LABEL } from '../config/hunt-config';
import { ROUND_BUTTON_RADIUS, TORPEDO_BUTTON_ARM_MS } from '../config/ui-config';
import type { InputState } from '../core/input-state';
import { raidNextSquad } from '../core/raid-manual';
import { RAID_END_NONE } from '../core/raid-types';
import { raidBoatActive } from '../core/raid-units';
import type { SpreadConfig } from '../core/salvo';
import { HoldButton } from '../systems/hold-button';
import type { Cancelable } from '../systems/pause-control';
import type { RaidBattle } from '../systems/raid-battle';
import { TorpedoButton } from '../systems/torpedo-button';
import { isEn, pick } from '../i18n/lang';
import { GUN_BUTTON_EN, SKILL_LABELS_EN, SMOKE_ACTIVE_EN, smokeCooldownEn } from '../i18n/en/hud';
import { RAID_MARK_EN } from '../i18n/en/raid';

/** 技能のボタンの倍率（任務の ui/weapon-panel と同じ R44 / 丸の絵の R48） */
const SKILL_BUTTON_SCALE = R_SKILL / ROUND_BUTTON_RADIUS;

export class RaidPanel {
  readonly layout: PanelLayout;
  private readonly torpedo: TorpedoButton;
  private readonly gun: HoldButton;
  private readonly smoke: HoldButton | null = null;
  private readonly lookout: HoldButton | null = null;
  private readonly switchBtn: HoldButton | null = null;
  private lastSmoke = -1;
  private lastSwitch = -3;
  /** 機銃の見え方（-1 押せない・0 押せる・1 撃っている＝濃く） */
  private lastGun = -2;

  constructor(scene: Phaser.Scene, private readonly input: InputState, private readonly b: RaidBattle, spread: SpreadConfig) {
    const L = (this.layout = panelLayout(GAME_WIDTH, { smoke: true, identify: false, switch: true }));
    this.torpedo = new TorpedoButton(scene, input, spread, L.torpedo.x, L.torpedo.y, 1);
    this.gun = new HoldButton(scene, L.gun.x, L.gun.y, pick(GUN_BUTTON_LABEL, GUN_BUTTON_EN), { onDown: () => (input.gunHeld = true), onUp: () => (input.gunHeld = false) }, TEXTURE_KEYS.gunButton, GUN_BUTTON_SCALE, {
      armMs: TORPEDO_BUTTON_ARM_MS,
      fontPx: GUN_BUTTON_FONT_PX,
    });
    const opt = { fontPx: SKILL_FONT_PX };
    for (const s of L.skills) {
      const label = isEn() ? SKILL_LABELS_EN[s.kind] : s.label; // 英語（config/hud-layout-config は何も import しないので使う所で選ぶ＝ui/weapon-panel と同じ）
      if (s.kind === 'smoke') this.smoke = new HoldButton(scene, s.x, s.y, label, { onUp: () => (input.smokeTap = true) }, TEXTURE_KEYS.roundButton, SKILL_BUTTON_SCALE, opt);
      else if (s.kind === 'lookout') this.lookout = new HoldButton(scene, s.x, s.y, label, { onDown: () => (input.lookout = true), onUp: () => (input.lookout = false) }, TEXTURE_KEYS.roundButton, SKILL_BUTTON_SCALE, opt);
      else if (s.kind === 'switch') this.switchBtn = new HoldButton(scene, s.x, s.y, label, { onDown: () => (input.switchTap = true) }, TEXTURE_KEYS.roundButton, SKILL_BUTTON_SCALE, opt);
    }
  }

  /** 一時停止で押しかけを取り消す操作 */
  controls(): (Cancelable | undefined)[] {
    return [this.torpedo, this.gun, this.smoke ?? undefined, this.lookout ?? undefined, this.switchBtn ?? undefined];
  }

  /** 毎フレーム（Hud の update） */
  update(): void {
    const w = this.b.w;
    const i = this.b.boarded;
    const sq = i >= 0 ? w.squads[i]! : null;
    let most = 0;
    if (sq) {
      for (let k = 0; k < sq.boats.length; k++) {
        const bt = sq.boats[k]!;
        if (raidBoatActive(bt) && bt.torpedoesLeft > most) most = bt.torpedoesLeft;
      }
    }
    const usable = sq !== null && w.end === RAID_END_NONE;
    this.torpedo.setRemaining(most);
    this.torpedo.setUsable(usable);
    this.torpedo.update();
    const gunKey = !usable ? -1 : this.input.gunHeld && sq.manual ? 1 : 0;
    if (gunKey !== this.lastGun) {
      this.lastGun = gunKey;
      this.gun.setEnabled(gunKey >= 0);
      this.gun.setAlphaOverride(gunKey === 1 ? GUN_FIRING_ALPHA : NaN); // 撃っている間だけ濃く（任務の ui/weapon-panel と同じ）
    }
    if (this.smoke && sq) {
      const sm = sq.smoke;
      const key = sm.activeLeftS > 0 ? 0 : sm.cooldownLeftS > 0 ? 1 + Math.ceil(sm.cooldownLeftS) : 1000;
      if (key !== this.lastSmoke) {
        this.lastSmoke = key;
        if (isEn()) this.smoke.setLabel(key === 0 ? SMOKE_ACTIVE_EN : key < 1000 ? smokeCooldownEn(key - 1) : SKILL_LABELS_EN.smoke);
        else this.smoke.setLabel(key === 0 ? '煙幕\n展開中' : key < 1000 ? `煙幕\n${key - 1}` : '煙幕');
        this.smoke.setEnabled(key === 1000);
      }
    }
    if (this.switchBtn) {
      // 次の乗れる隊（番号）。ほかに無く人の操縦なら「自動へ」（押せば方針に戻す）。どちらでもなければ灰色
      const next = raidNextSquad(w, i);
      const key = w.end !== RAID_END_NONE ? -2 : next >= 0 && next !== i ? next : sq !== null && sq.manual ? 100 : -1;
      if (key !== this.lastSwitch) {
        this.lastSwitch = key;
        if (isEn()) this.switchBtn.setLabel(key >= 0 && key < 100 ? RAID_MARK_EN.switchTo(key + 1) : key === 100 ? RAID_MARK_EN.switchAuto : SKILL_LABELS_EN.switch);
        else this.switchBtn.setLabel(key >= 0 && key < 100 ? `切替\n第${key + 1}隊` : key === 100 ? '切替\n自動へ' : '切替');
        this.switchBtn.setEnabled(key >= 0);
      }
    }
  }

  destroy(): void {
    this.torpedo.destroy();
    this.gun.destroy();
    this.smoke?.destroy();
    this.lookout?.destroy();
    this.switchBtn?.destroy();
  }
}
