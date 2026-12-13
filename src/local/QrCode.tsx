import React, { useMemo } from 'react';
import { Canvas, Path, Rect, Skia } from '@shopify/react-native-skia';
import qrcode from 'qrcode-generator';

/** Black-on-white QR code with a quiet zone, drawn with Skia. */
export function QrCode({ value, size }: { value: string; size: number }) {
  const { path, scale } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    const quiet = 2;
    const p = Skia.PathBuilder.Make();
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) {
          p.addRect(Skia.XYWHRect(c + quiet, r + quiet, 1, 1));
        }
      }
    }
    return { path: p.build(), scale: size / (n + 2 * quiet) };
  }, [value, size]);

  return (
    <Canvas style={{ width: size, height: size }}>
      <Rect x={0} y={0} width={size} height={size} color="white" />
      <Path path={path} color="black" transform={[{ scale }]} />
    </Canvas>
  );
}
