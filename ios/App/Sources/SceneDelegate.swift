import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else { return }

    let window = UIWindow(windowScene: windowScene)
    window.backgroundColor = UIColor(red: 0.06, green: 0.09, blue: 0.16, alpha: 1)
    window.rootViewController = WebViewController()
    window.makeKeyAndVisible()
    self.window = window
  }
}
