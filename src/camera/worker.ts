import { countDiscs, type Pixels } from './countDiscs';
import type { Corners } from './geometry';

// Counting takes seconds, so it runs apart from the screen.
self.onmessage = ({ data }: MessageEvent<{ pixels: Pixels; corners: Corners }>) => {
  self.postMessage(countDiscs(data.pixels, data.corners));
};
