import UIKit
import WebKit

/// Receives a generated file from the web layer and opens the iOS share sheet.
///
/// WKWebView cannot save `Blob` downloads, so `src/uplatnicaExport.ts` sends the
/// PDF over as base64 when this handler is available. The share sheet then lets
/// the user put it into Files, Mail, a chat, and so on.
final class ShareHandler: NSObject, WKScriptMessageHandler {
  static let messageName = "ipsShareFile"

  func userContentController(
    _ userContentController: WKUserContentController,
    didReceive message: WKScriptMessage
  ) {
    guard
      let body = message.body as? [String: Any],
      let base64 = body["base64"] as? String,
      let data = Data(base64Encoded: base64)
    else {
      return
    }

    let fileName = (body["fileName"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "file"
    let fileURL = FileManager.default.temporaryDirectory.appendingPathComponent(fileName)

    do {
      try data.write(to: fileURL, options: .atomic)
    } catch {
      print("IPS Primi: could not write \(fileName): \(error)")
      return
    }

    DispatchQueue.main.async {
      guard let presenter = ShareHandler.topViewController() else { return }

      let controller = UIActivityViewController(
        activityItems: [fileURL],
        applicationActivities: nil
      )
      if let popover = controller.popoverPresentationController {
        popover.sourceView = presenter.view
        popover.sourceRect = CGRect(
          x: presenter.view.bounds.midX,
          y: presenter.view.bounds.midY,
          width: 0,
          height: 0
        )
        popover.permittedArrowDirections = []
      }

      presenter.present(controller, animated: true)
    }
  }

  private static func topViewController() -> UIViewController? {
    let scene = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .first { $0.activationState == .foregroundActive }

    var controller = scene?.windows.first(where: \.isKeyWindow)?.rootViewController
    while let presented = controller?.presentedViewController {
      controller = presented
    }
    return controller
  }
}
