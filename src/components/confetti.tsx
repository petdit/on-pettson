import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

/** One fall of the confetti layer, in ms. */
const FALL_MS = 1800;
const COLORS = ['#FF5A5F', '#FFB400', '#00A699', '#4F7CFF', '#B15CFF', '#3DDC84'];
const PIECES = 36;

// Fixed pseudo-random layout (no Math.random: same picture every render and in tests).
const pieces = Array.from({ length: PIECES }, (_, i) => ({
  x: (i * 37) % 100,
  y: (i * 53) % 60,
  w: 2 + (i % 3),
  h: 4 + (i % 4),
  rotate: (i * 47) % 180,
  color: COLORS[i % COLORS.length],
}));

/**
 * Confetti drawn with react-native-svg; reanimated drops the whole layer once and fades it
 * out. Purely decorative and does not catch touches.
 */
export function Confetti() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: FALL_MS, easing: Easing.out(Easing.quad) });
  }, [progress]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value * 0.85,
    transform: [{ translateY: -60 + progress.value * 80 }],
  }));
  return (
    <Animated.View testID="confetti" pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        {pieces.map((p, i) => (
          <Rect
            key={i}
            x={p.x}
            y={p.y}
            width={p.w}
            height={p.h}
            fill={p.color}
            transform={`rotate(${p.rotate} ${p.x + p.w / 2} ${p.y + p.h / 2})`}
          />
        ))}
      </Svg>
    </Animated.View>
  );
}
