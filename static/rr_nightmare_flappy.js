// Reindeer Rush nightmare: flappy. Placeholder until the mini game is built; see rr_nightmares.js for the contract.
export class FlappyNightmare extends Phaser.Scene {
  constructor() {
    super('nightmare-flappy');
  }

  init({ width, height, headKey, onDone }) {
    Object.assign(this, { W: width, H: height, headKey, onDone });
  }

  create() {
    this.add.rectangle(0, 0, this.W, this.H, 0x05030f, 0.9).setOrigin(0);
    this.add.image(this.W / 2, this.H / 2, this.headKey).setDisplaySize(64, 64);
    this.time.delayedCall(2000, () => this.onDone(false));
  }
}
