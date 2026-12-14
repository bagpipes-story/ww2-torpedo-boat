// 殴り込みモード（v0.10.1 S1a）の戦闘の HUD の文（Phaser の Text 4 つ）: 上中央 2 行目（面・方針・夜明けまで）・3 行目（出来事の知らせ。RAID_EVENT_SHOW_MS の間・新しい出来事が替える）・
// 4 行目（乗っている隊）・右下の速さ（乗っている隊の隊長艇）。文は ui/raid-lines。§7: 値の鍵が変わった時だけ setText（毎フレームは鍵を比べるだけ）。世界は読むだけ。
// v0.11.0 S6: 英語は ui/raid-lines-en（鍵は日本語と同じ。面の名は作る時に 1 回）。
import type Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN } from '../config/game-config';
import { RAID_EVENT_SHOW_MS, RAID_EVENT_Y, RAID_LINE_PX, RAID_SPEED_PX, RAID_SQUAD_Y, RAID_TOP_Y } from '../config/raid-hud-config';
import { HUD_COLOR, HUD_COLOR_KPI, HUD_COLOR_STRONG, HUD_COLOR_WARN, SPEED_HUD_RIGHT_X, hudTextStyle } from '../config/ui-config';
import { raidEventIndex } from '../core/raid-events';
import { raidLeaderOf } from '../core/raid-manual';
import { raidSquadActive, raidSquadTorpedoes } from '../core/raid-units';
import { mpsToKt } from '../core/units';
import type { RaidBattle } from '../systems/raid-battle';
import { RAID_TONE_BAD, RAID_TONE_GOOD, raidEventJa, raidEventTone, raidSpeedLineJa, raidSquadLineJa, raidTopLineJa } from './raid-lines';
import { raidEventEn, raidSpeedLineEn, raidSquadLineEn, raidStageNameEn, raidTopLineEn } from './raid-lines-en';
import { isEn } from '../i18n/lang';

export class RaidHud {
  private readonly top: Phaser.GameObjects.Text;
  private readonly event: Phaser.GameObjects.Text;
  private readonly squad: Phaser.GameObjects.Text;
  private readonly speed: Phaser.GameObjects.Text;
  private lastTop = -1;
  private shownSeq = 0;
  private eventUntilMs = -Infinity;
  private lastSquad = -1;
  private lastSpeed = -1;
  /** 面の名の英語（英語の時だけ。作る時に 1 回） */
  private readonly stageNameEn: string;

  constructor(scene: Phaser.Scene, private readonly b: RaidBattle, private readonly stageNameJa: string) {
    this.stageNameEn = isEn() ? raidStageNameEn(b.w.setup.rules, b.w.setup.stage.n) : '';
    const cx = GAME_WIDTH / 2;
    this.top = scene.add.text(cx, RAID_TOP_Y, '', hudTextStyle(RAID_LINE_PX, HUD_COLOR_STRONG)).setOrigin(0.5, 0).setDepth(DEPTH.hud);
    this.event = scene.add.text(cx, RAID_EVENT_Y, '', hudTextStyle(RAID_LINE_PX)).setOrigin(0.5, 0).setDepth(DEPTH.hud).setVisible(false);
    this.squad = scene.add.text(cx, RAID_SQUAD_Y, '', hudTextStyle(RAID_LINE_PX, HUD_COLOR)).setOrigin(0.5, 0).setDepth(DEPTH.hud);
    this.speed = scene.add.text(SPEED_HUD_RIGHT_X, GAME_HEIGHT - HUD_MARGIN, '', hudTextStyle(RAID_SPEED_PX, HUD_COLOR_STRONG)).setOrigin(1, 1).setDepth(DEPTH.hud);
  }

  /** 毎フレーム（nowMs は scene.time.now＝出来事の行の表示の時計） */
  refresh(nowMs: number): void {
    const w = this.b.w;
    const sg = w.setup.stage;
    const sec = Math.max(0, Math.ceil(sg.durationS - w.nowS));
    const topKey = (sec * 8 + w.doctrine) * 8 + w.autoPick;
    if (topKey !== this.lastTop) {
      this.lastTop = topKey;
      this.top.setText(isEn() ? raidTopLineEn(sg.n, this.stageNameEn, w.doctrine, w.autoPick, sec) : raidTopLineJa(sg.n, this.stageNameJa, w.doctrine, w.autoPick, sec));
    }
    const ev = this.b.events;
    if (ev.seq !== this.shownSeq) {
      this.shownSeq = ev.seq;
      const i = raidEventIndex(ev, ev.seq);
      if (i >= 0) {
        const kind = ev.kind[i]!;
        const tone = raidEventTone(kind);
        this.event.setText(isEn() ? raidEventEn(kind, ev.a[i]!, ev.b[i]!) : raidEventJa(kind, ev.a[i]!, ev.b[i]!)).setColor(tone === RAID_TONE_GOOD ? HUD_COLOR_KPI : tone === RAID_TONE_BAD ? HUD_COLOR_WARN : HUD_COLOR_STRONG).setVisible(true);
        this.eventUntilMs = nowMs + RAID_EVENT_SHOW_MS;
      }
    } else if (this.event.visible && nowMs >= this.eventUntilMs) this.event.setVisible(false);
    this.refreshSquad();
  }

  private refreshSquad(): void {
    const w = this.b.w;
    const i = this.b.boarded;
    const sq = i >= 0 ? w.squads[i]! : null;
    const per = w.setup.rules.player.boatsPerSquad;
    const active = sq ? raidSquadActive(sq) : 0;
    const torps = sq ? raidSquadTorpedoes(sq) : 0;
    const key = sq ? (((((i * 2 + (sq.manual ? 1 : 0)) * 8 + sq.role) * 8 + sq.phase) * 8 + active) * 128 + torps) : -2;
    if (key !== this.lastSquad) {
      this.lastSquad = key;
      if (isEn()) this.squad.setText(sq ? raidSquadLineEn(i, sq.manual, sq.role, sq.phase, active, per, torps) : raidSquadLineEn(-1, false, 0, 0, 0, per, 0));
      else this.squad.setText(sq ? raidSquadLineJa(i, sq.manual, sq.role, sq.phase, active, per, torps) : raidSquadLineJa(-1, false, 0, 0, 0, per, 0));
    }
    const lead = sq ? raidLeaderOf(sq) : null;
    const kt = lead ? Math.round(mpsToKt(lead.state.speedMps)) : -1;
    const hdg = lead ? ((Math.round(lead.state.headingDeg) % 360) + 360) % 360 : 0;
    const sk = kt < 0 ? -2 : kt * 1000 + hdg;
    if (sk !== this.lastSpeed) {
      this.lastSpeed = sk;
      if (isEn()) this.speed.setText(lead ? raidSpeedLineEn(kt, hdg) : '');
      else this.speed.setText(lead ? raidSpeedLineJa(kt, hdg) : '');
    }
  }

  destroy(): void {
    this.top.destroy();
    this.event.destroy();
    this.squad.destroy();
    this.speed.destroy();
  }
}
