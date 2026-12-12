import React, { useState } from 'react';
import {
  LayoutChangeEvent,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FONTS, Settings, clampFontSize } from '../settings/types';
import { LiquidText, useLiquidTime } from './LiquidText';
import { formatDate, formatTime } from './useClock';

type Props = {
  settings: Settings;
  now: Date;
};

/**
 * Classic layout: hours over minutes in portrait, HH:MM on one line in landscape.
 * With autoSize the digits fill the available space on any screen/orientation.
 */
export function ClockFace({ settings, now }: Props) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ w: width, h: height });
  };

  const font = FONTS[settings.font];
  const t = formatTime(now, settings.use24h);
  const landscape = box.w > box.h;
  const extraLines = settings.showDate ? 0.25 : 0;

  let size = settings.fontSize;
  if (settings.autoSize && box.w > 0 && box.h > 0) {
    if (landscape) {
      // "HH:MM" (+ small seconds) on one line
      const chars = 5 + (settings.showSeconds ? 1.3 : 0);
      size = Math.min(
        (box.w * 0.94) / (chars * font.digitWidth),
        (box.h * 0.9) / (1 + extraLines),
      );
    } else {
      // two lines of "HH" / "MM"
      size = Math.min(
        (box.w * 0.94) / (2 * font.digitWidth),
        (box.h * 0.92) /
          (2 * 1.05 + extraLines + (settings.showSeconds ? 0.3 : 0)),
      );
    }
    size = clampFontSize(size);
  }

  const digit = [
    styles.digits,
    {
      color: settings.color,
      fontFamily: font.family,
      fontSize: size,
      lineHeight: Math.round(size * 1.05),
    },
  ];
  const small = {
    color: settings.color,
    fontFamily: font.family,
    fontSize: Math.max(14, Math.round(size * 0.18)),
  };
  const liquid = settings.colorMode === 'liquid';
  const time = useLiquidTime(liquid, settings.liquidSpeed);
  const lineHeight = Math.round(size * 1.05);
  const hasSide = settings.showSeconds || !!t.suffix;
  const bigText = (text: string, line: number, maxWidth: number) =>
    liquid ? (
      <LiquidText
        text={text}
        font={settings.font}
        size={size}
        maxWidth={maxWidth}
        time={time}
        refraction={settings.liquidRefraction}
        brightness={settings.liquidBrightness}
        palette={settings.liquidPalette}
        offsetY={line * lineHeight}
      />
    ) : (
      <Text style={digit} numberOfLines={1} adjustsFontSizeToFit>
        {text}
      </Text>
    );

  const secondsStyle = {
    color: settings.color,
    fontFamily: font.family,
    fontSize: Math.round(size * 0.28),
    opacity: 0.8,
  };

  return (
    <View style={styles.fill} onLayout={onLayout}>
      {box.w > 0 &&
        (landscape ? (
          <View style={styles.row}>
            {bigText(
              `${t.hours}:${t.minutes}`,
              0,
              box.w * (hasSide ? 0.75 : 0.94),
            )}
            {hasSide && (
              <View style={styles.side}>
                {t.suffix ? <Text style={small}>{t.suffix}</Text> : null}
                {settings.showSeconds && (
                  <Text style={secondsStyle}>{t.seconds}</Text>
                )}
              </View>
            )}
          </View>
        ) : (
          <View style={styles.column}>
            {bigText(t.hours, 0, box.w * 0.94)}
            {bigText(t.minutes, 1, box.w * 0.94)}
            {hasSide && (
              <Text style={secondsStyle}>
                {[settings.showSeconds ? t.seconds : '', t.suffix]
                  .filter(Boolean)
                  .join(' ')}
              </Text>
            )}
          </View>
        ))}
      {settings.showDate && box.w > 0 && (
        <Text style={[small, styles.date]} numberOfLines={1}>
          {formatDate(now)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  column: {
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  side: {
    marginLeft: 12,
    alignItems: 'flex-start',
  },
  digits: {
    textAlign: 'center',
    ...Platform.select({ android: { includeFontPadding: false } }),
  },
  date: {
    marginTop: 8,
    opacity: 0.8,
  },
});
