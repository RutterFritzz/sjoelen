import { PHOTO_SIZE, type Pixels } from './countDiscs';

export interface Photo {
  /** A smaller copy, without the location and other details the camera adds. */
  blob: Blob;
  url: string;
  pixels: Pixels;
}

async function toPhoto(canvas: HTMLCanvasElement, pixels: Pixels): Promise<Photo> {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('Photo could not be converted'))),
      'image/jpeg',
      0.9,
    ),
  );
  return { blob, url: URL.createObjectURL(blob), pixels };
}

/** Makes a photo of an image from the live view. */
export function photoFromPixels(pixels: Pixels): Promise<Photo> {
  const canvas = document.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(pixels.width, pixels.height);
  image.data.set(pixels.data);
  context.putImageData(image, 0, 0);
  return toPhoto(canvas, pixels);
}

/** Turns the photo upright and makes it the size the counter expects. */
export async function readPhoto(file: Blob): Promise<Photo> {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = PHOTO_SIZE / Math.max(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    return await toPhoto(canvas, { data, width, height });
  } finally {
    URL.revokeObjectURL(source);
  }
}
