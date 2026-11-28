import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';

describe('MaskView', () => {
  afterEach(() => { delete process.env.EXPO_PUBLIC_POSTHOG_REPLAY; });

  it.each([[undefined, undefined], ['true', 'ph-no-capture']])('replay %s', (flag, label) => {
    if (flag) process.env.EXPO_PUBLIC_POSTHOG_REPLAY = flag;
    jest.isolateModules(() => {
      jest.doMock('posthog-react-native', () => {
        const { View } = require('react-native');
        return { PostHogMaskView: (p: object) => <View {...p} accessibilityLabel="ph-no-capture" /> };
      });
      const { MaskView } = require('../MaskView');
      const { toJSON, getByText } = render(<MaskView><Text>+992</Text></MaskView>);
      expect(getByText('+992')).toBeTruthy();
      expect((toJSON() as { props: { accessibilityLabel?: string } }).props.accessibilityLabel).toBe(label);
    });
  });
});
