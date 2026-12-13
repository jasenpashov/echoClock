import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, PixelRatio, View } from 'react-native';
import {
  BlurMask,
  Canvas,
  Group,
  Mask,
  Paint,
  RuntimeShader,
  Shader,
  Skia,
  Text as SkText,
  useFont,
} from '@shopify/react-native-skia';
import { FontKey, PALETTES, PaletteKey } from '../settings/types';

const FONT_FILES: Record<FontKey, number> = {
  robotoMono: require('../../assets/fonts/RobotoMono-Bold.ttf'),
  robotoCondensed: require('../../assets/fonts/RobotoCondensed-Bold.ttf'),
  sourceCodePro: require('../../assets/fonts/SourceCodePro-Bold.ttf'),
  dmMono: require('../../assets/fonts/DMMono-Medium.ttf'),
  robotoThin: require('../../assets/fonts/Roboto-Thin.ttf'),
  tiny5: require('../../assets/fonts/Tiny5-Regular.ttf'),
};

/**
 * "Liquid glass": the input image is the text blurred by `bevel`, so its alpha
 * is a smooth height field (0 outside, 1 deep inside thick strokes).
 * Its gradient gives a surface normal; the normal bends the lookup into a slowly
 * flowing colour field (refraction) and adds a specular highlight and a bright
 * rim. The result is clipped to the sharp glyphs by the surrounding <Mask>.
 */
const GLASS_SKSL = `
uniform shader image;
uniform float time;
uniform float scale;   // device px per dp
uniform float bevel;   // dp
uniform float unit;    // font size in dp, sets the size of the colour blobs
uniform float2 offset; // dp, keeps the flow continuous across lines
uniform float refraction; // 0 = flat, 1 = default bend, up to ~3
uniform float brightness; // 1 = default
uniform float3 palA;      // cosine palette a + b*cos(2pi(c*t + d))
uniform float3 palB;
uniform float3 palC;
uniform float3 palD;

float h(float2 p) { return image.eval(p).a; }

half3 palette(float t) {
  return half3(palA + palB * cos(6.28318 * (palC * t + palD)));
}

half4 main(float2 p) {
  float d = max(1.0, bevel * scale * 0.5);
  float hx = h(p + float2(d, 0.0)) - h(p - float2(d, 0.0));
  float hy = h(p + float2(0.0, d)) - h(p - float2(0.0, d));
  float hc = h(p);
  // steeper glass edges with more refraction
  float3 n = normalize(float3(-hx, -hy, 0.35 / max(0.3, sqrt(refraction))));

  float2 q = (p / scale + offset) / unit;
  q += n.xy * 0.35 * refraction;
  float t = time * 0.12;
  float2 w = q;
  w += 0.45 * float2(sin(w.y * 2.1 + t * 3.0), cos(w.x * 1.7 - t * 2.3));
  w += 0.25 * float2(sin(w.y * 3.7 - t * 1.9), cos(w.x * 3.1 + t * 2.7));
  float v = sin(w.x * 2.3 + t) + sin(w.y * 2.9 - t * 1.3)
          + sin((w.x + w.y) * 1.6 + t * 0.7);
  half3 col = palette(v * 0.16 + t * 0.25);

  float3 L = normalize(float3(-0.5, -0.7, 0.6));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float3 R = reflect(-L, n);
  float spec = pow(clamp(R.z, 0.0, 1.0), 24.0);
  float rim = 1.0 - n.z;

  col = col * half(0.55 + 0.6 * diff);
  col += half3(spec * 0.9);
  col = mix(col, half3(1.0), half(rim * 0.25));
  col *= half(mix(0.75, 1.0, hc));
  col *= half(brightness);
  return half4(clamp(col, half3(0.0), half3(1.0)), 1.0);
}
`;

const GLASS = Skia.RuntimeEffect.Make(GLASS_SKSL);

/**
 * "Flowing colours": a diagonal band of the palette that slides through the
 * digits. Used as the text's paint shader, so p is in local dp coordinates.
 */
const GRADIENT_SKSL = `
uniform float time;
uniform float unit;    // font size in dp: one palette cycle spans ~3.5 digits
uniform float2 offset; // dp, keeps the band continuous across lines
uniform float rate;    // palette cycles per unit of time
uniform float3 palA;
uniform float3 palB;
uniform float3 palC;
uniform float3 palD;

half4 main(float2 p) {
  float2 q = (p + offset) / unit;
  float x = (q.x * 0.8 + q.y * 0.35) * 0.35 - time * rate;
  return half4(half3(palA + palB * cos(6.28318 * (palC * x + palD))), 1.0);
}
`;

const GRADIENT = Skia.RuntimeEffect.Make(GRADIENT_SKSL);

/**
 * Animation phase in "seconds × speed", updated at `fps` while the app is in
 * the foreground. The phase is accumulated, so changing `speed` (e.g. with the
 * slider) changes the pace without making the colours jump.
 */
export function useLiquidTime(
  enabled: boolean,
  speed: number,
  fps = 30,
): number {
  const [t, setT] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let timer: ReturnType<typeof setInterval> | undefined;
    let last = Date.now();
    const run = () => {
      if (!timer) {
        last = Date.now();
        timer = setInterval(() => {
          const now = Date.now();
          const dt = Math.min(0.25, (now - last) / 1000);
          last = now;
          setT(prev => prev + dt * speedRef.current);
        }, 1000 / fps);
      }
    };
    const pause = () => {
      if (timer) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    run();
    const sub = AppState.addEventListener('change', s =>
      s === 'active' ? run() : pause(),
    );
    return () => {
      pause();
      sub.remove();
    };
  }, [enabled, fps]);
  return t;
}

type Props = {
  text: string;
  font: FontKey;
  size: number;
  /** Shrinks the text if it would be wider than this (dp). */
  maxWidth?: number;
  time: number;
  refraction: number;
  brightness: number;
  palette: PaletteKey;
  /** glass = refracting liquid glass, gradient = flat colour band sliding through */
  variant?: 'glass' | 'gradient';
  /** gradient only: palette cycles per unit of time */
  rate?: number;
  /** Position of this line inside the clock, so the colours flow across lines. */
  offsetY?: number;
};

export function LiquidText({
  text,
  font,
  size,
  maxWidth,
  time,
  refraction,
  brightness,
  palette,
  variant = 'glass',
  rate = 0.03,
  offsetY = 0,
}: Props) {
  const pal = PALETTES[palette];
  const base = useFont(FONT_FILES[font], 100);

  const layout = useMemo(() => {
    if (!base) {
      return null;
    }
    const typeface = base.getTypeface();
    const advance100 = base
      .getGlyphWidths(base.getGlyphIDs(text))
      .reduce((a, b) => a + b, 0);
    let fontSize = size;
    if (maxWidth && advance100 > 0) {
      fontSize = Math.min(fontSize, (maxWidth / advance100) * 100);
    }
    const f = typeface ? Skia.Font(typeface, fontSize) : base;
    if (!typeface) {
      f.setSize(fontSize);
    }
    const width = Math.ceil((advance100 * fontSize) / 100);
    const height = Math.round(fontSize * 1.05);
    const ink = f.measureText(text);
    return {
      f,
      fontSize,
      width,
      height,
      x: (width - (advance100 * fontSize) / 100) / 2,
      y: (height - ink.height) / 2 - ink.y,
    };
  }, [base, text, size, maxWidth]);

  if (!layout || !GLASS || !GRADIENT) {
    // font still loading: keep the space so the layout doesn't jump
    return (
      <View style={{ width: size * 0.6 * text.length, height: size * 1.05 }} />
    );
  }

  if (variant === 'gradient') {
    return (
      <Canvas style={{ width: layout.width, height: layout.height }}>
        <SkText x={layout.x} y={layout.y} text={text} font={layout.f}>
          <Shader
            source={GRADIENT}
            uniforms={{
              time,
              unit: layout.fontSize,
              offset: [0, offsetY],
              rate,
              palA: pal.a,
              palB: pal.b,
              palC: pal.c,
              palD: pal.d,
            }}
          />
        </SkText>
      </Canvas>
    );
  }

  const bevel = Math.max(2, layout.fontSize * 0.035);
  const uniforms = {
    time,
    scale: PixelRatio.get(),
    bevel,
    unit: layout.fontSize,
    offset: [0, offsetY],
    refraction,
    brightness,
    palA: pal.a,
    palB: pal.b,
    palC: pal.c,
    palD: pal.d,
  };
  const glyphs = (
    <SkText
      x={layout.x}
      y={layout.y}
      text={text}
      font={layout.f}
      color="white"
    />
  );

  return (
    <Canvas style={{ width: layout.width, height: layout.height }}>
      <Mask mode="alpha" mask={glyphs}>
        <Group
          layer={
            <Paint>
              <RuntimeShader source={GLASS} uniforms={uniforms} />
            </Paint>
          }
        >
          <SkText
            x={layout.x}
            y={layout.y}
            text={text}
            font={layout.f}
            color="white"
          >
            <BlurMask blur={bevel} style="normal" />
          </SkText>
        </Group>
      </Mask>
    </Canvas>
  );
}
