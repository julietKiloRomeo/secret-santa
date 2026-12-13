// Portal music timing, no audio here. The view plays the song and sets the volume this returns.
// Fade in over the warning lead, hold while the player stays, fade out on a skip.
export const MUSIC = {
  fullVol: 0.5,
  fadeOutS: 1, // a skipped song is silent this long after the skip
};

export function createMusic() {
  let playing = false;
  let entered = false;
  let fadeIn = null; // {len, at}
  let fadeOut = null; // {from, at}
  let vol = 0;

  const stop = () => {
    playing = false;
    fadeIn = null;
    fadeOut = null;
    vol = 0;
  };

  return {
    warn(leadS) {
      if (playing) return;
      playing = true;
      entered = false;
      fadeIn = { len: leadS, at: 0 };
      vol = 0;
    },
    enter() {
      if (!playing || fadeOut) return;
      entered = true;
    },
    miss() {
      if (!playing || entered || fadeOut) return;
      fadeIn = null;
      fadeOut = { from: vol, at: 0 };
    },
    stop,
    isPlaying: () => playing,
    volume: () => vol,
    tick(dt) {
      if (!playing) return 0;
      if (fadeOut) {
        fadeOut.at += dt;
        if (fadeOut.at >= MUSIC.fadeOutS) {
          stop();
          return 0;
        }
        vol = fadeOut.from * (1 - fadeOut.at / MUSIC.fadeOutS);
      } else if (fadeIn) {
        fadeIn.at += dt;
        if (fadeIn.at >= fadeIn.len) {
          fadeIn = null;
          vol = MUSIC.fullVol;
        } else {
          vol = MUSIC.fullVol * (fadeIn.at / fadeIn.len);
        }
      }
      return vol;
    },
  };
}
