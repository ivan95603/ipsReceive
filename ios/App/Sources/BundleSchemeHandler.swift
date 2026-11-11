import Foundation
import WebKit

/// Serves the bundled web build over a custom URL scheme.
///
/// The Expo export references its assets with absolute paths (`/_expo/...`),
/// which cannot be resolved from a `file://` URL, so the bundle is exposed as
/// `app://local/...` instead.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
  static let schemeName = "app"

  private static let mimeTypes: [String: String] = [
    "html": "text/html",
    "js": "text/javascript",
    "mjs": "text/javascript",
    "css": "text/css",
    "json": "application/json",
    "map": "application/json",
    "svg": "image/svg+xml",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "ico": "image/x-icon",
    "ttf": "font/ttf",
    "otf": "font/otf",
    "woff": "font/woff",
    "woff2": "font/woff2",
  ]

  private let rootURL: URL

  override init() {
    let bundleRoot = Bundle.main.resourceURL ?? Bundle.main.bundleURL
    rootURL = bundleRoot.appendingPathComponent("www", isDirectory: true).standardizedFileURL
    super.init()
  }

  func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
    guard let url = urlSchemeTask.request.url else {
      respond(urlSchemeTask, status: 400, mimeType: "text/plain", body: Data())
      return
    }

    var path = url.path
    if path.isEmpty || path == "/" {
      path = "/index.html"
    }

    let fileURL = rootURL
      .appendingPathComponent(String(path.dropFirst()))
      .standardizedFileURL

    guard fileURL.path.hasPrefix(rootURL.path) else {
      respond(urlSchemeTask, status: 403, mimeType: "text/plain", body: Data())
      return
    }

    guard let body = try? Data(contentsOf: fileURL) else {
      respond(urlSchemeTask, status: 404, mimeType: "text/plain", body: Data("Not found".utf8))
      return
    }

    let mimeType = BundleSchemeHandler.mimeTypes[fileURL.pathExtension.lowercased()]
      ?? "application/octet-stream"
    respond(urlSchemeTask, status: 200, mimeType: mimeType, body: body)
  }

  func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
    // Nothing to cancel: responses are produced synchronously.
  }

  private func respond(_ task: WKURLSchemeTask, status: Int, mimeType: String, body: Data) {
    let url = task.request.url ?? URL(string: "\(BundleSchemeHandler.schemeName)://local/")!
    let headers = [
      "Content-Type": mimeType,
      "Content-Length": String(body.count),
      "Access-Control-Allow-Origin": "*",
    ]

    guard let response = HTTPURLResponse(
      url: url,
      statusCode: status,
      httpVersion: "HTTP/1.1",
      headerFields: headers
    ) else {
      return
    }

    task.didReceive(response)
    task.didReceive(body)
    task.didFinish()
  }
}
