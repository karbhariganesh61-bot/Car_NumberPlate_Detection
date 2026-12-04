import { BoundingBox, PlateFiltersPreview } from '../types/anpr';

/**
 * Loads an image URL into an HTMLImageElement and exports a clean JPEG data URL.
 */
export async function loadImageAsDataUrl(
  src: string,
  maxDimension = 1600
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = new Image();
  img.crossOrigin = 'anonymous';

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Unable to load image into optical canvas.'));
    img.src = src;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    width: targetW,
    height: targetH,
  };
}

/**
 * Captures the current frame from a <video> element into a JPEG data URL.
 */
export function captureVideoFrame(
  video: HTMLVideoElement,
  maxDimension = 1440
): { dataUrl: string; width: number; height: number } {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) {
    throw new Error('Video stream has no active frame dimensions yet.');
  }

  const scale = Math.min(1, maxDimension / Math.max(vw, vh));
  const targetW = Math.max(1, Math.round(vw * scale));
  const targetH = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  ctx.drawImage(video, 0, 0, targetW, targetH);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    width: targetW,
    height: targetH,
  };
}

/**
 * Computes Otsu's optimal binary threshold on a 256-bin luminance histogram.
 */
function computeOtsuThreshold(grayValues: Uint8Array): number {
  const histogram = new Uint32Array(256);
  const total = grayValues.length;
  for (let i = 0; i < total; i++) {
    histogram[grayValues[i]]++;
  }

  let sum = 0;
  for (let t = 0; t < 256; t++) {
    sum += t * histogram[t];
  }

  let sumB = 0;
  let wB = 0;
  let maxVariance = 0;
  let bestThreshold = 127;

  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVariance = wB * wF * (mB - mF) * (mB - mF);

    if (betweenVariance > maxVariance) {
      maxVariance = betweenVariance;
      bestThreshold = t;
    }
  }

  return bestThreshold;
}

/**
 * Crops the detected license plate bounding box from the frame and runs real
 * pixel-level OpenCV-equivalent filters:
 *   1. Cropped RGB ROI
 *   2. Grayscale luminance conversion (cv2.cvtColor)
 *   3. Contrast stretch / CLAHE approximation
 *   4. Otsu adaptive binary threshold (cv2.threshold)
 */
export async function generatePlatePreviews(
  frameDataUrl: string,
  box: BoundingBox
): Promise<PlateFiltersPreview> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load frame for plate cropping.'));
    img.src = frameDataUrl;
  });

  const imgW = img.naturalWidth;
  const imgH = img.naturalHeight;

  const rawX = (Math.max(0, Math.min(1000, box.xmin)) / 1000) * imgW;
  const rawY = (Math.max(0, Math.min(1000, box.ymin)) / 1000) * imgH;
  const rawW = ((Math.max(0, Math.min(1000, box.xmax)) - Math.max(0, Math.min(1000, box.xmin))) / 1000) * imgW;
  const rawH = ((Math.max(0, Math.min(1000, box.ymax)) - Math.max(0, Math.min(1000, box.ymin))) / 1000) * imgH;

  // Pad slightly around detected plate for cleaner OCR boundary preview
  const padX = Math.max(4, rawW * 0.08);
  const padY = Math.max(4, rawH * 0.12);

  const sx = Math.max(0, Math.floor(rawX - padX));
  const sy = Math.max(0, Math.floor(rawY - padY));
  const sw = Math.max(12, Math.min(imgW - sx, Math.ceil(rawW + padX * 2)));
  const sh = Math.max(8, Math.min(imgH - sy, Math.ceil(rawH + padY * 2)));

  // Upscale small crops for crisp pipeline inspection
  const targetW = Math.max(240, Math.min(480, Math.round(sw * 2)));
  const targetH = Math.max(60, Math.round((targetW / sw) * sh));

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = targetW;
  baseCanvas.height = targetH;
  const baseCtx = baseCanvas.getContext('2d');
  if (!baseCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  baseCtx.imageSmoothingEnabled = true;
  baseCtx.imageSmoothingQuality = 'high';
  baseCtx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const originalCropUrl = baseCanvas.toDataURL('image/png');
  const srcData = baseCtx.getImageData(0, 0, targetW, targetH);
  const pixels = srcData.data;
  const numPixels = targetW * targetH;
  const gray = new Uint8Array(numPixels);

  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < numPixels; i++) {
    const idx = i * 4;
    const lum = Math.round(0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]);
    gray[i] = lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  // 2. Grayscale canvas
  const grayCanvas = document.createElement('canvas');
  grayCanvas.width = targetW;
  grayCanvas.height = targetH;
  const grayCtx = grayCanvas.getContext('2d')!;
  const grayImg = grayCtx.createImageData(targetW, targetH);
  for (let i = 0; i < numPixels; i++) {
    const idx = i * 4;
    const v = gray[i];
    grayImg.data[idx] = v;
    grayImg.data[idx + 1] = v;
    grayImg.data[idx + 2] = v;
    grayImg.data[idx + 3] = 255;
  }
  grayCtx.putImageData(grayImg, 0, 0);
  const grayscaleUrl = grayCanvas.toDataURL('image/png');

  // 3. Contrast Stretch (CLAHE approximation)
  const stretched = new Uint8Array(numPixels);
  const lumRange = Math.max(1, maxLum - minLum);
  for (let i = 0; i < numPixels; i++) {
    stretched[i] = Math.min(255, Math.max(0, Math.round(((gray[i] - minLum) / lumRange) * 255)));
  }

  const claheCanvas = document.createElement('canvas');
  claheCanvas.width = targetW;
  claheCanvas.height = targetH;
  const claheCtx = claheCanvas.getContext('2d')!;
  const claheImg = claheCtx.createImageData(targetW, targetH);
  for (let i = 0; i < numPixels; i++) {
    const idx = i * 4;
    const v = stretched[i];
    claheImg.data[idx] = v;
    claheImg.data[idx + 1] = v;
    claheImg.data[idx + 2] = v;
    claheImg.data[idx + 3] = 255;
  }
  claheCtx.putImageData(claheImg, 0, 0);
  const claheUrl = claheCanvas.toDataURL('image/png');

  // 4. Otsu Binary Threshold
  const otsu = computeOtsuThreshold(stretched);
  const threshCanvas = document.createElement('canvas');
  threshCanvas.width = targetW;
  threshCanvas.height = targetH;
  const threshCtx = threshCanvas.getContext('2d')!;
  const threshImg = threshCtx.createImageData(targetW, targetH);
  for (let i = 0; i < numPixels; i++) {
    const idx = i * 4;
    const v = stretched[i] >= otsu ? 255 : 0;
    threshImg.data[idx] = v;
    threshImg.data[idx + 1] = v;
    threshImg.data[idx + 2] = v;
    threshImg.data[idx + 3] = 255;
  }
  threshCtx.putImageData(threshImg, 0, 0);
  const thresholdUrl = threshCanvas.toDataURL('image/png');

  const contrastScore = Math.round((lumRange / 255) * 100);

  return {
    originalCropUrl,
    grayscaleUrl,
    claheUrl,
    thresholdUrl,
    widthPx: Math.round(sw),
    heightPx: Math.round(sh),
    otsuThreshold: otsu,
    contrastScore,
  };
}
