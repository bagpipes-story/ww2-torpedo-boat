// 端の印の共有の持ち物（v0.13.20）: 描く層（systems/hud-layer）と置き場（ui/marker-field）を、場面ごとに 1 つ。印（ui/edge-marker）は場面から引く＝作る側（hud-markers・rescue-markers …）の引数を変えない。
import type Phaser from 'phaser';
import type { HudLayer } from '../systems/hud-layer';
import type { MarkerField } from './marker-field';

export interface MarkerHost {
  readonly layer: HudLayer;
  readonly field: MarkerField;
  /** 帰る段（帰投の印を一番明るく） */
  goHome: boolean;
  /** 実秒の時計（脈） */
  t: number;
}
const HOSTS = new WeakMap<Phaser.Scene, MarkerHost>();
export const setMarkerHost = (scene: Phaser.Scene, h: MarkerHost): void => void HOSTS.set(scene, h);
export const markerHostOf = (scene: Phaser.Scene): MarkerHost | undefined => HOSTS.get(scene);
