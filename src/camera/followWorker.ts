import type { Pixels } from './countDiscs';
import { createFollower } from './follow';

const follow = createFollower();
self.onmessage = ({ data }: MessageEvent<{ pixels: Pixels; careful: boolean }>) => {
  self.postMessage(follow(data.pixels, data.careful));
};
