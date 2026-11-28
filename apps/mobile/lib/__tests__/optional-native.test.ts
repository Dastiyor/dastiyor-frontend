import { requireOptionalNativeModule } from 'expo';
import { hasNativeModule } from '@/lib/optional-native';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));
const lookup = requireOptionalNativeModule as jest.Mock;

describe('hasNativeModule', () => {
  it('reports whether the build has the module', () => {
    lookup.mockReturnValueOnce({}).mockReturnValueOnce(null).mockImplementationOnce(() => { throw new Error('x'); });
    expect([hasNativeModule('A'), hasNativeModule('B'), hasNativeModule('C')]).toEqual([true, false, false]);
  });
});
