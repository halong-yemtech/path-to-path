import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { WorldScene } from '../game/WorldScene';
import type { GameStore } from '../session/store';

export const sceneProbe: { scene: WorldScene | null } = { scene: null };
/** Hosts the Phaser game for one race. */
export function WorldView({ store, onScene }: { store: GameStore; onScene?: (s: WorldScene) => void }) {
  const host = useRef<HTMLDivElement>(null), sky = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let game: Phaser.Game | null = null, gone = false;
    const fonts = ['700 26px "Barlow Condensed"', '600 19px "Barlow Condensed"', '18px "Lilita One"'].map((f) => document.fonts.load(f));
    void Promise.allSettled(fonts).then(() => {
      if (gone || !host.current || !sky.current) return;
      const scene = new WorldScene({ canvas: sky.current, store });
      game = new Phaser.Game({
        type: Phaser.AUTO, parent: host.current, backgroundColor: '#3f96bd', scene, banner: false, disableContextMenu: true,
        // The minimum keeps the renderer valid while the page swaps screens and the host has no size.
        scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%', min: { width: 64, height: 64 } }, audio: { noAudio: true }, input: { keyboard: false, gamepad: false },
        render: { antialias: true, powerPreference: 'high-performance', maxTextures: 16 },
      });
      sceneProbe.scene = scene;
      onScene?.(scene);
    });
    return () => { gone = true; game?.destroy(true); if (sceneProbe.scene) sceneProbe.scene = null; };
  }, [store]);
  return <div className="world"><div className="world-g" ref={host} /><canvas className="world-sky" ref={sky} aria-hidden /></div>;
}
