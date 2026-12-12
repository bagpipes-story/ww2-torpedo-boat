// 殴り込みモード（v0.10.1 S1b）の一時停止の画面の全体方針の段（ユーザーの決め U-A2「方針は出撃前の編成の画面と一時停止の画面で変える」）: 見出しと data の enabled の方針のボタン（今の方針に枠）。
// 押すと戦闘の持ち主の setDoctrine（systems/raid-battle。世界は止まっている＝次の固定ステップから寄る前の隊の役が替わる・出来事の行で知らせる）。
// scenes/pause-scene が殴り込みの時だけ作る（任務の一時停止は今のまま）。物は作る時だけ・押した時だけ setSelected（§7）。
import type Phaser from 'phaser';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { PAUSE_BACKING_ALPHA } from '../config/menu-config';
import {
  RAID_PAUSE_DOCTRINE_BACK_PAD, RAID_PAUSE_DOCTRINE_LABEL_JA, RAID_PAUSE_DOCTRINE_LABEL_PX, RAID_PAUSE_DOCTRINE_LABEL_Y, RAID_PAUSE_DOCTRINE_PX, REGISTRY_KEY_RAID, raidPauseDoctrineRect,
} from '../config/raid-hud-config';
import { HUD_COLOR, hudTextStyle } from '../config/ui-config';
import { RAID_DOCTRINE_IDS } from '../core/raid-data';
import type { RaidBattle } from '../systems/raid-battle';
import { MenuButton } from './menu-ui';
import { RAID_DOCTRINE_JA } from './raid-lines';
import { pick } from '../i18n/lang';
import { PAUSE_EN } from '../i18n/en/pause';
import { RAID_DOCTRINE_EN } from '../i18n/en/raid';

export class RaidPauseDoctrine {
  private readonly buttons: MenuButton[] = [];
  /** ボタンの並びの方針の番号（RAID_DOCTRINE_*。data の enabled だけ） */
  private readonly ids: number[] = [];

  /** 止めた戦闘（Registry の REGISTRY_KEY_RAID）があれば作る */
  static of(scene: Phaser.Scene): RaidPauseDoctrine | null {
    const b = scene.registry.get(REGISTRY_KEY_RAID) as RaidBattle | undefined;
    return b ? new RaidPauseDoctrine(scene, b) : null;
  }

  private constructor(scene: Phaser.Scene, private readonly battle: RaidBattle) {
    const enabled = battle.w.setup.rules.doctrines.enabled;
    RAID_DOCTRINE_IDS.forEach((id, d) => {
      if (enabled.includes(id)) this.ids.push(d);
    });
    const n = this.ids.length;
    if (n === 0) return;
    const first = raidPauseDoctrineRect(0, n, GAME_WIDTH);
    const last = raidPauseDoctrineRect(n - 1, n, GAME_WIDTH);
    const pad = RAID_PAUSE_DOCTRINE_BACK_PAD;
    // 暗幕の上・文字とボタンの下に敷く黒（scenes/pause-scene の back と同じ。下の HUD の字が透けない）
    scene.add
      .rectangle(first.x - pad, RAID_PAUSE_DOCTRINE_LABEL_Y - pad, last.x + last.w - first.x + 2 * pad, first.y + first.h - RAID_PAUSE_DOCTRINE_LABEL_Y + 2 * pad, 0x000000, PAUSE_BACKING_ALPHA)
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud - 0.5);
    scene.add.text(GAME_WIDTH / 2, RAID_PAUSE_DOCTRINE_LABEL_Y, pick(RAID_PAUSE_DOCTRINE_LABEL_JA, PAUSE_EN.doctrineLabel), hudTextStyle(RAID_PAUSE_DOCTRINE_LABEL_PX, HUD_COLOR)).setOrigin(0.5, 0).setDepth(DEPTH.hud);
    const names = pick(RAID_DOCTRINE_JA, RAID_DOCTRINE_EN); // 英語（v0.11.0 S2）
    this.ids.forEach((d, i) => {
      this.buttons.push(new MenuButton(scene, { ...raidPauseDoctrineRect(i, n, GAME_WIDTH), title: names[d] ?? '', titlePx: RAID_PAUSE_DOCTRINE_PX, align: 'center' }, () => this.pick(d)));
    });
    this.refresh();
  }

  private pick(d: number): void {
    this.battle.setDoctrine(d);
    this.refresh();
  }

  /** 今の方針のボタンに枠（変わった時だけ＝MenuButton の setSelected） */
  private refresh(): void {
    const cur = this.battle.w.doctrine;
    this.buttons.forEach((b, i) => b.setSelected(this.ids[i] === cur));
  }

  destroy(): void {
    for (const b of this.buttons) b.destroy();
    this.buttons.length = 0;
  }
}
