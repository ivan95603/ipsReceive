import UIKit
import WebKit

/// Hosts the exported Expo web build inside a full screen WKWebView.
final class WebViewController: UIViewController {
  private var webView: WKWebView!
  private let shareHandler = ShareHandler()

  override func viewDidLoad() {
    super.viewDidLoad()

    view.backgroundColor = UIColor(red: 0.06, green: 0.09, blue: 0.16, alpha: 1)

    let configuration = WKWebViewConfiguration()
    configuration.setURLSchemeHandler(
      BundleSchemeHandler(),
      forURLScheme: BundleSchemeHandler.schemeName
    )
    configuration.allowsInlineMediaPlayback = true
    // Lets the web layer hand generated files (the uplatnica PDF) to iOS.
    configuration.userContentController.add(shareHandler, name: ShareHandler.messageName)

    let webView = WKWebView(frame: view.bounds, configuration: configuration)
    webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    webView.isOpaque = false
    webView.backgroundColor = .clear
    webView.scrollView.backgroundColor = .clear
    webView.scrollView.bounces = false
    // Let the page draw behind the home indicator instead of being inset.
    webView.scrollView.contentInsetAdjustmentBehavior = .never

    view.addSubview(webView)
    self.webView = webView

    if let url = URL(string: "\(BundleSchemeHandler.schemeName)://local/index.html") {
      webView.load(URLRequest(url: url))
    }
  }

  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}
