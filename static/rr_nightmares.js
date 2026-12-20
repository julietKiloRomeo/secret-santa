// Nightmare mini games for Reindeer Rush. Each is a Phaser scene launched over the paused run.
// Contract: the scene gets init data { width, height, headKey, onDone } and calls onDone(escaped) exactly once.
import { SnakeNightmare } from './rr_nightmare_snake.js';
import { PacNightmare } from './rr_nightmare_pac.js';
import { FlappyNightmare } from './rr_nightmare_flappy.js';

export const NIGHTMARE_SCENES = { snake: SnakeNightmare, pac: PacNightmare, flappy: FlappyNightmare };
export const sceneKey = (kind) => `nightmare-${kind}`;
export const HEAD_KEY = 'rudolph-head'; // static/sprites/rudolph/head.png, loaded by the run scene
