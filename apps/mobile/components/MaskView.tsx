/**
 * A View whose contents are blacked out in session replays: phone numbers, SMS
 * codes and chat messages. Text fields are masked by PostHog itself.
 */
import { View, type ViewProps } from 'react-native';

function maskComponent(): React.ComponentType<ViewProps & { children: React.ReactNode }> | undefined {
  if (process.env.EXPO_PUBLIC_POSTHOG_REPLAY !== 'true') return undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('posthog-react-native').PostHogMaskView;
  } catch {
    return undefined;
  }
}

const Masked = maskComponent();

export function MaskView({ children, ...props }: ViewProps & { children: React.ReactNode }) {
  return Masked ? <Masked {...props}>{children}</Masked> : <View {...props}>{children}</View>;
}
