import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { decodeQrBytes, isLeftQr } from '../../domain/einvoiceQr';

/**
 * 即時相機掃描電子發票 QR（左右兩個）。
 * 找到左邊 QR 後再等一下右邊（品項續行，以 ** 開頭），然後回傳。
 * 有 BarcodeDetector（Android Chrome）就用；否則用 jsQR（iPhone Safari）。
 */
export function LiveScanner({ onResult, onClose }: { onResult: (left: string, right: string) => void; onClose: (err?: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState('開啟相機中…');
  const done = useRef(false);
  const cb = useRef({ onResult, onClose });
  cb.current = { onResult, onClose };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let left = '';
    let right = '';
    let leftAt = 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    type Detector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };
    const BD = (window as unknown as { BarcodeDetector?: new (o: unknown) => Detector }).BarcodeDetector;
    let detector: Detector | null = null;
    try {
      detector = BD ? new BD({ formats: ['qr_code'] }) : null;
    } catch {
      detector = null;
    }

    const finish = () => {
      if (done.current) return;
      done.current = true;
      try {
        navigator.vibrate?.(60);
      } catch {
        /* 不支援震動 */
      }
      cb.current.onResult(left, right);
    };

    const take = (text: string) => {
      if (isLeftQr(text)) {
        if (!left) {
          left = text;
          leftAt = Date.now();
          setStatus('讀到發票了，正在讀品項…');
        }
      } else if (text.startsWith('**')) right = text;
    };

    const scanFrame = async () => {
      const v = videoRef.current;
      if (!v || done.current || v.readyState < 2) return;
      const w = 720;
      const h = Math.round((v.videoHeight / v.videoWidth) * w) || 540;
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(v, 0, 0, w, h);
      if (detector) {
        try {
          (await detector.detect(canvas)).forEach((c) => take(c.rawValue));
        } catch {
          detector = null;
        }
      } else {
        for (let n = 0; n < 2; n++) {
          const img = ctx.getImageData(0, 0, w, h);
          const code = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
          if (!code) break;
          take(decodeQrBytes(Uint8Array.from(code.binaryData)));
          const l = code.location;
          const xs = [l.topLeftCorner.x, l.topRightCorner.x, l.bottomLeftCorner.x, l.bottomRightCorner.x];
          const ys = [l.topLeftCorner.y, l.topRightCorner.y, l.bottomLeftCorner.y, l.bottomRightCorner.y];
          ctx.fillStyle = '#fff';
          ctx.fillRect(Math.min(...xs) - 6, Math.min(...ys) - 6, Math.max(...xs) - Math.min(...xs) + 12, Math.max(...ys) - Math.min(...ys) + 12);
        }
      }
      // 左右都讀到，或左邊讀到後 1.2 秒（有些發票品項全在左邊）
      if (left && (right || Date.now() - leftAt > 1200)) finish();
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
        setStatus('把發票的兩個 QR Code 放進框內');
        const loop = async () => {
          await scanFrame();
          if (!done.current) timer = window.setTimeout(loop, 120);
        };
        loop();
      } catch (e) {
        const name = (e as Error).name;
        cb.current.onClose(
          name === 'NotAllowedError'
            ? window.claude
            ? '在 claude.ai 裡無法使用相機即時掃描，請改用「拍照／選照片」，或用網頁版 onlydog614.github.io/track-package 開啟。'
            : '沒有相機權限，請到手機設定允許瀏覽器使用相機，或改用「拍照／選照片」。'
            : '這裡無法開啟相機，請改用「拍照／選照片」。',
        );
      }
    })();

    return () => {
      done.current = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="scanner" role="dialog" aria-modal="true" aria-label="掃描發票 QR Code">
      <video ref={videoRef} playsInline muted />
      <div className="scanner-frame" aria-hidden />
      <p className="scanner-status" role="status">{status}</p>
      <button className="btn big" onClick={() => onClose()}>
        取消
      </button>
    </div>
  );
}

/** 這個環境有沒有可能用相機（真正能不能用要等使用者允許） */
export function cameraMaybeAvailable(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}
