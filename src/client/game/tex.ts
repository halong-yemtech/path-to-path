import type Phaser from 'phaser';

/**
 * Register a canvas as a texture. Phaser's own addCanvas keeps a pixel copy by reading the whole canvas
 * back, which stalls for tens of milliseconds per sheet, so textures are created directly instead.
 */
export function canvasTexture(scene: Phaser.Scene, key: string, c: HTMLCanvasElement): Phaser.Textures.Texture {
  const t = scene.textures.create(key, c as unknown as HTMLImageElement, c.width, c.height)!;
  t.add('__BASE', 0, 0, 0, c.width, c.height);
  return t;
}
/** Upload the canvas again after drawing on it. */
export const uploadTexture = (t: Phaser.Textures.Texture): void => { t.source[0].update(); };
