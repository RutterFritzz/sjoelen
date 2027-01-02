import type { Pixels } from './countDiscs';
import { findBox, followBox, SURE_SCORE, type Pose } from './findBox';
import type { Corners } from './geometry';

/** A box that was found before may look a bit worse, for example in a blurred image. */
const LOST_SCORE = 0.68;
const MAX_MISSES = 3;

/** Keeps track of the box in the images of a moving camera. Gives null while it can't see it. */
export function createFollower(): (pixels: Pixels, careful: boolean) => Corners | null {
  let pose: Pose | null = null;
  let misses = 0;
  /** The camera moved on during the long first search or while the box was out of sight. */
  let behind = false;
  return (pixels, careful) => {
    if (!pose) {
      const found = findBox(pixels);
      if (found.score < SURE_SCORE) return null;
      pose = found.pose;
      misses = 0;
      behind = true;
      return found.corners;
    }
    const found = followBox(pixels, pose, careful || behind);
    if (found.score >= LOST_SCORE) {
      pose = found.pose;
      misses = 0;
      behind = false;
      return found.corners;
    }
    behind = true;
    if (++misses === MAX_MISSES) pose = null;
    return null;
  };
}
