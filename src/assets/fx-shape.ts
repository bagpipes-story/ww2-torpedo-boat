// 演出の Phaser に依らない小さい式（v0.7.0 S3b の爆発・航跡・水柱・砲口炎の式は v0.13.16 でやめた＝火は assets/fire-*、水は assets/water-*・systems/hull-water）。update で使う式は確保しない（CLAUDE.md §7）。
export type SpeedBand = 'stop' | 'silent' | 'cruise' | 'full';

/** Cubic.easeOut（聴音の輪が広がる曲線） */
export function easeOutCubic(t: number): number {
  const u = 1 - Math.min(1, Math.max(0, t));
  return 1 - u * u * u;
}
