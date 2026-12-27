/** The interface: soft wood and a kalimba, short enough to be heard a thousand times. */
import { bp, hump, line, lp, mix, near, pink, room, strike, white, type Buf } from './dsp';
import { inRoom, knock, mallet, one, pluck, puff, sparkle, takes, tap, thump, tune, whoosh, type Folder } from './parts';

const air = (d: number, a: number, b: number): Buf => whoosh(d, a, b, 0.9);
const paper = (d: number, a: number, b: number): Buf => mix([air(d, a, b), 1], [bp(white(d, (t) => hump(d)(t) * (0.5 + 0.5 * Math.sin(t * 61) ** 2)), b, 1.2), 0.35]);
export const ui: Folder = {
  startup: one(() => room(mix([bp(pink(2.2, hump(2.2)), line([0, 300], [1.1, 1500], [2.2, 500]), 0.9), 0.6], [tune(['D4', 'A4', 'D5', 'F#5', 'A5'], 0.17, 1.5), 0.9, 0.3], [mallet('D3', 1.4), 0.5, 0.3], [sparkle(1, 8), 0.12, 1.1]), 1.8, 0.35)),
  'menu-appear': one(() => inRoom(mix([air(0.5, 500, 2100), 0.5], [pluck('A4', 0.9, 0.4), 0.5, 0.14], [pluck('E5', 0.9, 0.4), 0.45, 0.24]), 0.8, 0.3)),
  hover: takes(3, () => mix([tap(near(1250, 0.02), 0.012, 0.6), 0.8], [mallet('D6', 0.09, 0.3), 0.3])),
  click: takes(3, () => mix([tap(near(560, 0.03), 0.035), 1], [thump(150, 0.05, 0.4), 0.4])),
  release: takes(3, () => mix([tap(near(930, 0.03), 0.02, 0.6), 0.9], [mallet('A5', 0.12, 0.3), 0.25])),
  confirm: one(() => mix([tap(560, 0.03), 0.4], [tune(['D5', 'A5'], 0.075, 0.6), 0.9])),
  cancel: one(() => mix([tap(480, 0.03), 0.4], [tune(['A4', 'E4'], 0.085, 0.5, mallet), 0.9])),
  denied: takes(2, () => mix([knock(near(210), 0.06), 0.9], [knock(near(198), 0.06), 0.7, 0.1])),
  'settings-open': one(() => mix([paper(0.26, 700, 2300), 0.7], [tap(700, 0.03), 0.5, 0.18], [mallet('A5', 0.3, 0.4), 0.3, 0.2])),
  'settings-close': one(() => mix([paper(0.22, 2100, 700), 0.7], [tap(520, 0.03), 0.6, 0.16])),
  character: takes(3, (i) => mix([puff(1700, 0.03, 1), 0.3], [pluck(['D5', 'E5', 'F#5'][i], 0.6, 0.6), 0.9], [pluck(['A5', 'B5', 'C#6'][i], 0.6, 0.4), 0.4, 0.06])),
  switch: takes(2, () => mix([air(0.2, 900, 2600), 0.6], [mallet('E5', 0.25, 0.4), 0.5, 0.08])),
  mode: one(() => mix([thump(110, 0.1, 0.6), 0.6], [tune(['D4', 'A4', 'D5'], 0.08, 0.8), 0.9, 0.03])),
  'room-create': one(() => inRoom(mix([knock(420, 0.06), 0.5], [knock(520, 0.06), 0.5, 0.11], [tune(['A4', 'D5', 'E5', 'A5'], 0.09, 0.9), 0.8, 0.2]), 0.7, 0.25)),
  join: takes(2, (i) => mix([knock(380, 0.05), 0.4], [tune(i ? ['A4', 'E5'] : ['A4', 'D5'], 0.09, 0.8), 0.9, 0.05])),
  leave: one(() => mix([tune(['D5', 'A4'], 0.11, 0.7, mallet), 0.8], [knock(260, 0.07), 0.4, 0.2])),
  ready: one(() => mix([tap(700, 0.04), 0.6], [pluck('F#5', 0.6), 0.6, 0.02], [pluck('A5', 0.7), 0.7, 0.09])),
  'all-ready': one(() => inRoom(mix([tune(['D5', 'F#5', 'A5', 'D6'], 0.085, 1), 0.9], [mallet('D4', 0.9), 0.5, 0.25], [mallet('A4', 0.9), 0.4, 0.25]), 0.9, 0.3)),
  'race-start': one(() => room(mix([air(0.9, 300, 3200), 0.6], [thump(56, 0.4, 0.8), 0.8, 0.5], [tune(['D4', 'D5', 'A5'], 0.1, 1.1), 0.7, 0.5]), 1.1, 0.3)),
  'panel-open': takes(2, () => mix([lp(paper(0.3, 500, 1700), 3600), 0.8], [mallet('D5', 0.3, 0.3), 0.22, 0.12])),
  'panel-close': takes(2, () => mix([lp(paper(0.24, 1600, 500), 3200), 0.8], [thump(140, 0.05, 0.4), 0.3, 0.16])),
  'map-open': one(() => mix([bp(white(0.5, (t) => hump(0.5, 0.7)(t) * (0.4 + 0.6 * Math.abs(Math.sin(t * 33)))), 2900, 0.8), 0.8], [air(0.45, 500, 1700), 0.5], [thump(150, 0.06, 0.6), 0.3, 0.38])),
  'map-close': one(() => mix([bp(white(0.36, (t) => hump(0.36, 0.7)(t) * (0.4 + 0.6 * Math.abs(Math.sin(t * 41)))), 2500, 0.8), 0.8], [thump(130, 0.07, 0.7), 0.5, 0.26])),
  'map-zoom': takes(2, () => mix([air(0.16, 1100, 2100), 0.6], [tap(1400, 0.012, 0.6), 0.4, 0.06])),
  'map-select': takes(2, () => mix([tap(near(1050, 0.02), 0.025, 0.7), 0.9], [mallet('A5', 0.2, 0.4), 0.45, 0.01])),
  'racer-select': takes(2, () => mix([tap(near(820, 0.02), 0.03, 0.7), 0.8], [mallet('D5', 0.3, 0.4), 0.5], [mallet('F#5', 0.3, 0.4), 0.4, 0.06])),
  route: one(() => mix([knock(330, 0.05), 0.6], [paper(0.24, 900, 2700), 0.35, 0.02], [tune(['A4', 'D5', 'E5'], 0.07, 0.7), 0.7, 0.05])),
  'toggle-on': one(() => mix([tap(780, 0.02), 0.7], [mallet('E5', 0.25, 0.4), 0.5, 0.03])), 'toggle-off': one(() => mix([tap(620, 0.02), 0.7], [mallet('B4', 0.25, 0.4), 0.5, 0.03])),
  slider: takes(2, () => mix([tap(near(1500, 0.03), 0.01, 0.5), 1], [strike(0.05, 700, [[1, 1, 0.03]]), 0.4])),
  camera: takes(2, () => air(0.46, 420, 1500)),
  'hit-good': takes(2, (i) => tune(i ? ['A5', 'E6'] : ['A5', 'D6'], 0.05, 0.4)), 'hit-miss': takes(2, () => mix([knock(near(230), 0.07), 0.9], [mallet('D#4', 0.3), 0.6, 0.03])), 'hit-perfect': one(() => mix([tune(['D5', 'F#5', 'A5', 'D6'], 0.05, 0.8), 0.9], [sparkle(0.6, 8), 0.35, 0.15])), 'hit-key': takes(3, () => tap(near(860, 0.03), 0.018, 0.7)),
};
