// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addSceneDelegate, sceneManifest } = require('../../plugins/withSceneDelegate');

const TEMPLATE = `public class AppDelegate: ExpoAppDelegate {
  var window: UIWindow?

  public override func application() -> Bool {
    bindReactNativeFactory(factory)

#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif

    return true
  }
}
`;

it('starts React Native from a scene delegate instead of the AppDelegate', () => {
  const result: string = addSceneDelegate(TEMPLATE);
  expect(result).not.toContain('UIWindow(frame:');
  expect(result).toContain('appLaunchOptions = launchOptions');
  expect(result).toContain('class SceneDelegate: UIResponder, UIWindowSceneDelegate');
  expect(result.match(/startReactNative\(/g)).toHaveLength(1);
});

it('runs once', () => {
  const once = addSceneDelegate(TEMPLATE);
  expect(addSceneDelegate(once)).toBe(once);
});

it.each([
  ['the window setup', TEMPLATE.replace('UIScreen.main.bounds', 'frame')],
  ['the window property', TEMPLATE.replace('  var window: UIWindow?\n', '')],
])('fails loudly when %s has changed', (_name, source) => {
  expect(() => addSceneDelegate(source)).toThrow('withSceneDelegate');
});

it('declares the delegate to iOS', () => {
  const [scene] = sceneManifest().UISceneConfigurations.UIWindowSceneSessionRoleApplication;
  expect(scene.UISceneDelegateClassName).toBe('$(PRODUCT_MODULE_NAME).SceneDelegate');
});
