"use client";

import { Loader2Icon } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** Draws a QR code locally from its raw text (no external service). */
export function QrImage({ text, label, size = 256 }: { text: string; label: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(text, { margin: 1, width: size }).then((url) => active && setSrc(url));
    return () => {
      active = false;
    };
  }, [text, size]);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- generated data URL
    <img src={src} alt={label} width={size} height={size} className="rounded-lg border" />
  ) : (
    <div className="flex items-center justify-center rounded-lg border" style={{ width: size, height: size }}>
      <Loader2Icon className="animate-spin text-muted-foreground" aria-hidden />
    </div>
  );
}
