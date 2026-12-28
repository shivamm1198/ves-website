// Browser-only: everything here happens on the member's own device. Their photo
// is never uploaded anywhere.

import {
  CERTIFICATE_SIZE,
  LINES,
  PHOTO_BOX,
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

export function drawCertificate(
  canvas: HTMLCanvasElement,
  {
    template,
    member,
    photo,
    font,
  }: {
    template: HTMLImageElement;
    member: CertificateMember;
    photo: HTMLImageElement | null;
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
}
