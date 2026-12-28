// Browser-only: everything here happens on the member's own device. Their photo
// and signature are never uploaded anywhere.

import {
  CERTIFICATE_SIZE,
  LINES,
  PHOTO_BOX,
  SIGNATURE_BOX,
  certificateText,
  type CertificateMember,
} from "./layout";

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read that image."));
    image.src = src;
  });
}

/**
 * Turns a photo of a signature on paper into ink on a transparent background,
 * trimmed to the ink. Returns null if there is no signature to be found.
 */
export function cleanSignature(image: HTMLImageElement) {
  const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  // Transparent PNGs become ink on white, like a scan.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);

  const pixels = ctx.getImageData(0, 0, width, height);
  const { data } = pixels;
  const light = new Uint8Array(width * height);
  const histogram = new Array<number>(256).fill(0);
  for (let i = 0; i < light.length; i++) {
    light[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    histogram[light[i]]++;
  }
  // The paper is whatever most of the picture is; grey or yellowish is fine.
  let paper = 255;
  for (let seen = 0; paper > 0; paper--) {
    seen += histogram[paper];
    if (seen >= light.length * 0.3) break;
  }

  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let i = 0; i < light.length; i++) {
    const darkness = (paper - light[i]) / Math.max(paper, 1);
    const alpha = Math.round(Math.min(1, Math.max(0, (darkness - 0.18) / 0.22)) * 255);
    data[i * 4 + 3] = alpha;
    if (alpha > 128) {
      const x = i % width;
      const y = Math.floor(i / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  ctx.putImageData(pixels, 0, 0);

  const trimmed = document.createElement("canvas");
  trimmed.width = right - left + 1;
  trimmed.height = bottom - top + 1;
  trimmed.getContext("2d")!.drawImage(canvas, -left, -top);
  return trimmed;
}

export function drawCertificate(
  canvas: HTMLCanvasElement,
  {
    template,
    member,
    photo,
    signature,
    font,
  }: {
    template: HTMLImageElement;
    member: CertificateMember;
    photo: HTMLImageElement | null;
    signature: HTMLCanvasElement | null;
    /** CSS font-family list for the filled-in details. */
    font: string;
  },
) {
  const { width, height } = CERTIFICATE_SIZE;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(template, 0, 0, width, height);

  const text = certificateText(member);
  ctx.fillStyle = "#111";
  for (const [field, line] of Object.entries(LINES[member.category])) {
    const value = text[field as keyof typeof text];
    const room = line.x2 - line.x1 - 30;
    // Shrink long names until they fit on the line.
    let size = 56;
    do ctx.font = `700 ${size}px ${font}`;
    while (ctx.measureText(value).width > room && (size -= 2) > 28);
    ctx.textAlign = line.center ? "center" : "left";
    ctx.fillText(value, line.center ? (line.x1 + line.x2) / 2 : line.x1 + 18, line.y - 14, room);
  }

  if (photo) {
    const box = PHOTO_BOX;
    const scale = Math.max(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
    const w = photo.naturalWidth * scale;
    const h = photo.naturalHeight * scale;
    ctx.save();
    ctx.beginPath();
    // Older phones have no roundRect; square corners are fine there.
    if (ctx.roundRect) ctx.roundRect(box.x, box.y, box.width, box.height, box.radius);
    else ctx.rect(box.x, box.y, box.width, box.height);
    ctx.clip();
    // Crop a little less from the top, where the head is.
    ctx.drawImage(photo, box.x + (box.width - w) / 2, box.y + (box.height - h) * 0.35, w, h);
    ctx.restore();
  }

  if (signature) {
    const box = SIGNATURE_BOX;
    const scale = Math.min(box.width / signature.width, box.height / signature.height);
    const w = signature.width * scale;
    const h = signature.height * scale;
    ctx.drawImage(signature, box.x + (box.width - w) / 2, box.y + (box.height - h), w, h);
  }
}
