import Phaser from 'phaser';

export const BGM_KEY = 'bgm-dungeon';
const BGM_VOLUME = 0.35;

/**
 * Garante que a música de fundo da masmorra esteja tocando em loop contínuo,
 * respeitando a política de autoplay do navegador sem duplicar faixas entre cenas.
 */
export function ensureBackgroundMusic(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(BGM_KEY)) {
    return;
  }

  const existing = scene.sound.get(BGM_KEY);
  const bgm = existing ?? scene.sound.add(BGM_KEY, { loop: true, volume: BGM_VOLUME });

  if (bgm.isPlaying) {
    return;
  }

  if (scene.sound.locked) {
    scene.sound.once(Phaser.Sound.Events.UNLOCKED, () => {
      if (!bgm.isPlaying) {
        bgm.play();
      }
    });
    return;
  }

  bgm.play();
}
