export const BGM_AUDIO_PATH = '/assets/audio/dungeon_4.mp3';

class AudioController {
  private audio: HTMLAudioElement | null = null;
  private muted = false;

  public ensurePlaying(): void {
    if (typeof Audio === 'undefined') return;
    if (!this.audio) {
      this.audio = new Audio(BGM_AUDIO_PATH);
      this.audio.loop = true;
      this.audio.volume = 0.35;
      this.audio.muted = this.muted;
    }
    if (this.audio.paused) {
      void this.audio.play().catch(() => {
        // Autoplay pode ser bloqueado antes da primeira interação do usuário
      });
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.audio) {
      this.audio.muted = muted;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public stop(): void {
    if (!this.audio) return;
    this.audio.pause();
    this.audio.currentTime = 0;
  }
}

export const audioController = new AudioController();
