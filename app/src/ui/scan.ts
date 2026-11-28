import jsQR from 'jsqr';
import { decodeQrBytes } from '../domain/einvoiceQr';

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('照片無法讀取'));
      i.src = url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function draw(img: HTMLImageElement, max: number) {
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return { c, ctx };
}

/** 從照片找出最多兩個 QR Code（電子發票左右各一個），回傳文字 */
export async function readQrCodes(file: Blob): Promise<string[]> {
  const img = await loadImage(file);
  const found: string[] = [];
  for (const max of [1400, 2200, 900]) {
    const { c, ctx } = draw(img, max);
    for (let n = 0; n < 2; n++) {
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(data.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
      if (!code) break;
      const text = decodeQrBytes(Uint8Array.from(code.binaryData));
      if (!found.includes(text)) found.push(text);
      // 把找到的這個 QR 塗白，再找第二個
      const xs = [code.location.topLeftCorner.x, code.location.topRightCorner.x, code.location.bottomLeftCorner.x, code.location.bottomRightCorner.x];
      const ys = [code.location.topLeftCorner.y, code.location.topRightCorner.y, code.location.bottomLeftCorner.y, code.location.bottomRightCorner.y];
      const pad = 8;
      ctx.fillStyle = '#fff';
      ctx.fillRect(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2);
    }
    if (found.length >= 2) break;
  }
  return found;
}

/** 縮小成給 Claude 看的 JPEG */
export async function shrinkForAi(file: Blob, max = 1600): Promise<Blob> {
  const img = await loadImage(file);
  const { c } = draw(img, max);
  return new Promise((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.85));
}
