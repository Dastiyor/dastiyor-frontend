/**
 * Move the app to the UIScene lifecycle.
 *
 * iOS 27 traps at launch any app built with the iOS 27 SDK (Xcode 27) that has
 * no scene delegate, and Expo SDK 54 generates none. This declares one, starts
 * React Native from it, and hands links back to the AppDelegate, which UIKit
 * stops calling once an app has scenes. Drop it when Expo's template adopts
 * scenes.
 */
const { withAppDelegate, withInfoPlist } = require('expo/config-plugins');

const MARKER = '// dastiyor: scene lifecycle';

// The window setup in Expo's AppDelegate.swift template.
const WINDOW_BLOCK =
  /#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\(\n\s*withModuleName: "main",\n\s*in: window,\n\s*launchOptions: launchOptions\)\n#endif\n/;

const KEEP_OPTIONS = `    ${MARKER}
    // SceneDelegate makes the window and starts React Native.
    appLaunchOptions = launchOptions
`;

const SCENE_DELEGATE = `
${MARKER}
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }
    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window

    // A link that launched the app arrives here, not in the launch options.
    // React Native reads it from those options, Expo from the AppDelegate calls.
    var launchOptions = appDelegate.appLaunchOptions ?? [:]
    if let url = connectionOptions.urlContexts.first?.url {
      launchOptions[.url] = url
    }
    let webActivity = connectionOptions.userActivities.first { $0.activityType == NSUserActivityTypeBrowsingWeb }
    if let webActivity {
      launchOptions[.userActivityDictionary] = [
        UIApplication.LaunchOptionsKey.userActivityType.rawValue: webActivity.activityType,
        "UIApplicationLaunchOptionsUserActivityKey": webActivity,
      ] as [String: Any]
    }
    open(connectionOptions.urlContexts)
    if let webActivity {
      resume(webActivity)
    }

    appDelegate.reactNativeFactory?.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
    window.makeKeyAndVisible()
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    open(URLContexts)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    resume(userActivity)
  }

  private func open(_ contexts: Set<UIOpenURLContext>) {
    for context in contexts {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [.openInPlace: context.options.openInPlace]
      if let source = context.options.sourceApplication {
        options[.sourceApplication] = source
      }
      _ = UIApplication.shared.delegate?.application?(UIApplication.shared, open: context.url, options: options)
    }
  }

  private func resume(_ userActivity: NSUserActivity) {
    _ = UIApplication.shared.delegate?.application?(
      UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }
}
`;

function addSceneDelegate(source) {
  if (source.includes(MARKER)) return source;
  if (!WINDOW_BLOCK.test(source)) {
    throw new Error('withSceneDelegate: the window setup in AppDelegate.swift has changed');
  }
  const property = '  var window: UIWindow?\n';
  if (!source.includes(property)) {
    throw new Error('withSceneDelegate: AppDelegate.swift has no window property');
  }
  return (
    source
      .replace(property, `${property}  var appLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?\n`)
      .replace(WINDOW_BLOCK, KEEP_OPTIONS) + SCENE_DELEGATE
  );
}

function sceneManifest() {
  return {
    UIApplicationSupportsMultipleScenes: false,
    UISceneConfigurations: {
      UIWindowSceneSessionRoleApplication: [
        {
          UISceneConfigurationName: 'Default',
          UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
        },
      ],
    },
  };
}

module.exports = function withSceneDelegate(config) {
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.UIApplicationSceneManifest = sceneManifest();
    return cfg;
  });
  return withAppDelegate(config, (cfg) => {
    if (cfg.modResults.language !== 'swift') {
      throw new Error('withSceneDelegate: expected a Swift AppDelegate');
    }
    cfg.modResults.contents = addSceneDelegate(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.addSceneDelegate = addSceneDelegate;
module.exports.sceneManifest = sceneManifest;
