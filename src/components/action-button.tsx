import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ActionButtonProps = Omit<PressableProps, 'children'> & {
  label: string;
  /** Optional second line under the label. */
  detail?: string;
  /** 'primary' is filled; 'plain' is a quiet surface. */
  variant?: 'primary' | 'plain';
};

/** A labelled pressable. Disabled buttons are dimmed and ignore presses. */
export function ActionButton({ label, detail, variant = 'plain', disabled, style, accessibilityState, ...rest }: ActionButtonProps) {
  const theme = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      disabled={disabled}
      style={(state) => [
        styles.button,
        { backgroundColor: primary ? theme.text : theme.backgroundElement },
        disabled ? styles.disabled : null,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      <ThemedText type="smallBold" style={primary ? { color: theme.background } : undefined}>
        {label}
      </ThemedText>
      {detail ? (
        <ThemedText type="small" themeColor="textSecondary" style={primary ? { color: theme.background } : undefined}>
          {detail}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
  },
  disabled: {
    opacity: 0.4,
  },
});
