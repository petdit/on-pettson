import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ThemedText } from '@/components/themed-text';
import { useInstallIdStore } from '@/state/install-id-store';

export default function ProfileScreen() {
  const installId = useInstallIdStore((s) => s.installId);
  return (
    <PlaceholderScreen
      name="profile"
      title="Profile"
      line="Your points history shows up here soon. Every rep counts.">
      <ThemedText type="small" themeColor="textSecondary" testID="install-id">
        {installId ?? ''}
      </ThemedText>
    </PlaceholderScreen>
  );
}
