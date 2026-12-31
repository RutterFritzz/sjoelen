import { countDiscs, type Pixels } from './countDiscs';
import { findBox, SURE_SCORE } from './findBox';
import type { Corners } from './geometry';

// Finding the box and counting take seconds, so they run apart from the screen.
self.onmessage = ({ data }: MessageEvent<{ pixels: Pixels; corners: Corners | null }>) => {
  let { corners } = data;
  if (!corners) {
    const found = findBox(data.pixels);
    if (found.score >= SURE_SCORE) corners = found.corners;
  }
  self.postMessage(corners && { corners, counts: countDiscs(data.pixels, corners) });
};
