// 戦闘の画面の道具（scripts/headless/hud-page。v0.13.20）の寸法の写しが、画面の寸法（config/hud-sea-config・hud-card-config・hud-dial-config・control-toggle-config）と合っている。頁の中で動く道具は config を読めないので、ここで照らす。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTROL_TOGGLE_R, controlToggleRing } from '../src/config/control-toggle-config';
import { CARD } from '../src/config/hud-card-config';
import { DIAL_STATE_R, DIAL_X, DIAL_Y, PAD_GUN, PAD_SKILL } from '../src/config/hud-dial-config';
import { KEEP, PIN, TOP_LINE } from '../src/config/hud-sea-config';

const { HUD_KEEP: K } = (await import(/* @vite-ignore */ ['..', 'scripts', 'headless', 'hud-page.mjs'].join('/'))) as { HUD_KEEP: Record<'card' | 'pause' | 'dial' | 'tubes' | 'gun' | 'column', Record<string, number>> & { lineRight: number; minPx: number } };

describe('hud-page の寸法', () => {
  it('押す物と札の絵を覆い、画面の「よける範囲」より広くない', () => {
    expect([K.card.x, K.card.y, K.card.h]).toEqual([CARD.x, CARD.y, CARD.h]);
    expect([K.dial.x, K.dial.y]).toEqual([DIAL_X, DIAL_Y]);
    expect(K.dial.r!).toBeGreaterThanOrEqual(DIAL_STATE_R + 2.4);
    expect(K.dial.r!).toBeLessThanOrEqual(KEEP.dial.r);
    expect([K.pause.x, K.pause.y]).toEqual([KEEP.pause.x, KEEP.pause.y]);
    for (const s of controlToggleRing(4)) expect(Math.hypot(s.x - K.pause.x!, s.y - K.pause.y!) + CONTROL_TOGGLE_R).toBeLessThanOrEqual(K.pause.r! + 0.01);
    expect(K.pause.r!).toBeLessThanOrEqual(KEEP.pause.r);
    expect(K.tubes).toEqual(KEEP.tubes);
    expect([K.gun.dx, K.gun.y, K.gun.r]).toEqual([PAD_GUN.dx, PAD_GUN.y, PAD_GUN.r]);
    expect(K.column.dx!).toBeGreaterThanOrEqual(PAD_SKILL.dx + PAD_SKILL.r);
    expect(K.column).toEqual(KEEP.column);
    expect(K.lineRight).toBe(TOP_LINE.right);
    expect(PIN.up).toBeGreaterThanOrEqual(26);
  });
  it('頁の中で読む名前が画面の部品にある（名を替えたら道具も直す）', () => {
    const src = (p: string): string => readFileSync(`src/${p}.ts`, 'utf8');
    for (const [p, names] of [
      ['ui/order-plate', ['get shown', 'get midX', 'get halfW', 'private readonly act:', 'private readonly why:', 'private red', 'private readonly at =']], ['ui/info-line', ['get shown', 'get left', 'get right', 'get bottom', 'get full', 'private readonly text:']],
      ['ui/edge-marker', ['get isShown', 'get shownX', 'get shownY', 'private moveA', 'showM', 'private over', 'private a =', 'private readonly isHome', 'size = 1']], ['systems/hud-layer', ['private readonly under']],
      ['ui/battle-hud', ['readonly sea:', 'readonly card:', 'readonly pads:', 'readonly host:', 'readonly layer:']], ['core/sea-view', ["'hudSeaView'", 'boatX', 'pano']], ['ui/line-buffer', ["text = ''", "color = ''"]], ['ui/objective-line', ['private readonly text:']], ['ui/dawn-banner', ['private readonly texts']],
    ] as const) for (const n of names) expect(src(p), `${p} の ${n}`).toContain(n);
    expect(src('scenes/hud-scene')).toMatch(/private hud\?: BattleHud;[\s\S]*private desk\?: MissionDesk;[\s\S]*private cue\?: WeaponCue;/);
    expect(src('ui/mission-desk')).toContain('constructor(private readonly buffer: LineBuffer)');
  });
});
