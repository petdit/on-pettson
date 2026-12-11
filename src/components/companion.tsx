import { View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { DEFAULT_COMPANION_IDENTITY, companionTitle } from '@/components/companion-copy';
import type { CompanionIdentity, CompanionPick } from '@/domain/companion';

/** Swole level as shown: 1 (fresh) .. 5 (max swole). Domain swoleLevel 0..4 maps to +1. */
export type CompanionLevel = 1 | 2 | 3 | 4 | 5;
export type CompanionPose = 'idle' | 'flex';

export type CompanionProps = {
  level: CompanionLevel;
  pose?: CompanionPose;
  size?: number;
  /** Pick (look) and name (accessibility label). Neutral, unnamed by default. */
  identity?: CompanionIdentity;
};

/** Domain swole level (0..4) -> companion level (1..5), clamped. */
export function companionLevel(swoleLevel: number): CompanionLevel {
  return Math.min(5, Math.max(1, Math.round(swoleLevel) + 1)) as CompanionLevel;
}

const SKIN = '#F2B38B';
const SHIRT: Record<CompanionPick, string> = { bro: '#E4572E', sis: '#B455D6', neutral: '#4F7CFF' };
const HAIR = '#5A3A22';
const STROKE = '#2B2B2B';

/**
 * Placeholder companion: a stick-ish figure whose arms and shoulders thicken with the level.
 * 'flex' raises both arms into a double-biceps pose. The pick sets the shirt colour; Sis has a
 * ponytail. Real art replaces this later.
 */
export function Companion({ level, pose = 'idle', size = 120, identity = DEFAULT_COMPANION_IDENTITY }: CompanionProps) {
  const title = companionTitle(identity);
  const arm = 4 + level * 2.5; // arm stroke width
  const shoulders = 22 + level * 4; // torso width
  const cx = 50;
  const torsoX = cx - shoulders / 2;
  const shoulderY = 42;
  const left = cx - shoulders / 2;
  const right = cx + shoulders / 2;
  // Flex: upper arm out, forearm up, fist (circle) at the top. Idle: arms hang down.
  const elbowY = pose === 'flex' ? shoulderY : shoulderY + 18;
  const elbowDX = pose === 'flex' ? 14 : 4;
  const handY = pose === 'flex' ? shoulderY - 18 : shoulderY + 34;
  const handDX = pose === 'flex' ? 14 : 6;
  return (
    <View
      testID={`companion-${pose}`}
      accessibilityRole="image"
      accessibilityLabel={pose === 'flex' ? `${title} flexing` : title}
      style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {/* legs */}
        <Line x1={cx - 6} y1={74} x2={cx - 10} y2={96} stroke={STROKE} strokeWidth={6} strokeLinecap="round" />
        <Line x1={cx + 6} y1={74} x2={cx + 10} y2={96} stroke={STROKE} strokeWidth={6} strokeLinecap="round" />
        {/* torso */}
        <Rect x={torsoX} y={shoulderY - 4} width={shoulders} height={36} rx={8} fill={SHIRT[identity.pick]} />
        {/* arms: shoulder -> elbow -> hand, both sides */}
        <Line x1={left} y1={shoulderY} x2={left - elbowDX} y2={elbowY} stroke={SKIN} strokeWidth={arm} strokeLinecap="round" />
        <Line x1={left - elbowDX} y1={elbowY} x2={left - handDX} y2={handY} stroke={SKIN} strokeWidth={arm} strokeLinecap="round" />
        <Line x1={right} y1={shoulderY} x2={right + elbowDX} y2={elbowY} stroke={SKIN} strokeWidth={arm} strokeLinecap="round" />
        <Line x1={right + elbowDX} y1={elbowY} x2={right + handDX} y2={handY} stroke={SKIN} strokeWidth={arm} strokeLinecap="round" />
        {pose === 'flex' ? (
          <>
            <Circle cx={left - handDX} cy={handY} r={arm / 2 + 2} fill={SKIN} />
            <Circle cx={right + handDX} cy={handY} r={arm / 2 + 2} fill={SKIN} />
          </>
        ) : null}
        {/* head (Sis: a ponytail behind it) */}
        {identity.pick === 'sis' ? <Circle cx={cx + 12} cy={18} r={6} fill={HAIR} /> : null}
        <Circle cx={cx} cy={24} r={12} fill={SKIN} />
        <Circle cx={cx - 4} cy={22} r={1.5} fill={STROKE} />
        <Circle cx={cx + 4} cy={22} r={1.5} fill={STROKE} />
        <Line x1={cx - 4} y1={29} x2={cx + 4} y2={29} stroke={STROKE} strokeWidth={1.5} strokeLinecap="round" />
      </Svg>
    </View>
  );
}
