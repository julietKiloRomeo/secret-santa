// Under-roof music timing, no audio here. The view plays the song and sets the volume this returns.
// Song clock starts at the portal warning; the pickup at 13s is heard only by players who entered.
export const MUSIC = {
  quietVol: 0.03,
  warmVol: 0.12,
  fullVol: 0.5,
  warmS: 12, // quiet swell reaches warm by here
  pickupS: 13, // full volume, only once entered
  fadeEndS: 14, // a skipped song is silent by here
};

export function createMusic() {
  let playing = false;
  let entered = false;
  let t = 0;
  let vol = 0;
  let fade = null; // {from, len, at}

  const stop = () => {
    playing = false;
    fade = null;
    vol = 0;
  };

  const ramp = () => {
    if (t >= MUSIC.pickupS && entered) return MUSIC.fullVol;
    const k = Math.min(1, t / MUSIC.warmS);
    return MUSIC.quietVol + (MUSIC.warmVol - MUSIC.quietVol) * k;
  };

  return {
    warn() {
      if (playing) return;
      playing = true;
      entered = false;
      t = 0;
      vol = MUSIC.quietVol;
    },
    enter() {
      if (!playing) return;
      entered = true;
      fade = null;
    },
    miss() {
      if (!playing || entered || fade) return;
      if (t >= MUSIC.fadeEndS) {
        stop();
        return;
      }
      fade = { from: vol, len: MUSIC.fadeEndS - t, at: 0 };
    },
    stop,
    isPlaying: () => playing,
    volume: () => vol,
    tick(dt) {
      if (!playing) return 0;
      t += dt;
      if (fade) {
        fade.at += dt;
        if (fade.at >= fade.len) {
          stop();
          return 0;
        }
        vol = fade.from * (1 - fade.at / fade.len);
      } else {
        if (!entered && t >= MUSIC.fadeEndS) {
          stop();
          return 0;
        }
        vol = ramp();
      }
      return vol;
    },
  };
}
