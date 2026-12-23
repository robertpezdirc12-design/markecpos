import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface ReceiptQrCodeProps {
  payload: string;
  size?: number;
  label?: string;
}

export function ReceiptQrCode({ payload, size = 128, label }: ReceiptQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!payload) {
      setDataUrl(null);
      return;
    }
    QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: size * 2,
      color: {
        dark: '#1C1C1A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [payload, size]);

  if (!dataUrl) {
    return (
      <div
        className="border border-dashed border-[#DEDFD8] rounded flex items-center justify-center text-[10px] text-[#63635D] mx-auto"
        style={{ width: size, height: size }}
      >
        QR koda…
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <img
        src={dataUrl}
        alt={label || 'Kontrolna QR koda računa'}
        width={size}
        height={size}
        className="block rounded border border-[#DEDFD8]/60 bg-white"
      />
      {label && <span className="text-[10px] text-[#63635D] text-center">{label}</span>}
    </div>
  );
}
