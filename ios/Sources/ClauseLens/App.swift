import SwiftUI
import VisionKit
import WebKit

@main
struct ClauseLensApp: App {
    var body: some Scene { WindowGroup { RootView() } }
}

private let desk = Color(red: 0.875, green: 0.902, blue: 0.945)
private let ink = Color(red: 0.09, green: 0.149, blue: 0.361)
private let thread = Color(red: 0.831, green: 0.078, blue: 0.184)

struct RootView: View {
    @AppStorage("server") private var server = ""
    @State private var problem = ""
    @State private var scanning = false
    @State private var scans: [String] = []
    @State private var shared: SharedFile?

    var body: some View {
        ZStack {
            desk.ignoresSafeArea()
            if let url = URL(string: server), url.host != nil {
                WebView(url: url, scans: $scans, scan: { scanning = true }, share: { shared = SharedFile(url: $0) },
                        failed: { problem = $0; server = "" })
                    .ignoresSafeArea(edges: .bottom)
            } else {
                Connect(problem: problem) { problem = ""; server = $0 }
            }
        }
        .preferredColorScheme(.light)
        .fullScreenCover(isPresented: $scanning) {
            Scanner { pages in scanning = false; scans = pages }.ignoresSafeArea()
        }
        .sheet(item: $shared) { ShareSheet(url: $0.url) }
    }
}

struct SharedFile: Identifiable {
    let url: URL
    var id: String { url.path }
}

/// Asks for the server address the first time, or when it cannot be reached.
struct Connect: View {
    let problem: String
    let open: (String) -> Void
    @AppStorage("lastServer") private var address = ""

    private var normalized: String? {
        var text = address.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return nil }
        if !text.contains("://") { text = (text.first!.isNumber ? "http://" : "https://") + text }
        guard let url = URL(string: text), url.host != nil else { return nil }
        return text
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 8) {
                Text("Clause")
                Capsule().fill(thread).frame(width: 30, height: 4)
                Text("Lens")
            }.font(.title.bold())
            Text("Find the traps in your agreement before you sign it").font(.largeTitle.bold())
            Text("Enter the ClauseLens address shown on your computer.")
            TextField("192.168.1.5:8800", text: $address)
                .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                .padding(14).background(.white, in: RoundedRectangle(cornerRadius: 8))
                .onSubmit { if let normalized { open(normalized) } }
            if !problem.isEmpty { Text(problem).foregroundStyle(thread) }
            Button { if let normalized { open(normalized) } } label: {
                Text("Open ClauseLens").bold().frame(maxWidth: .infinity).padding(.vertical, 8)
            }.buttonStyle(.borderedProminent).tint(ink).disabled(normalized == nil)
        }
        .foregroundStyle(ink).padding(24)
    }
}

struct WebView: UIViewRepresentable {
    let url: URL
    @Binding var scans: [String]
    let scan: () -> Void
    let share: (URL) -> Void
    let failed: (String) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.userContentController.add(context.coordinator, name: "scan")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .clear
        view.load(URLRequest(url: url, timeoutInterval: 12))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.parent = self
        guard !scans.isEmpty else { return }
        let pages = scans
        DispatchQueue.main.async { scans = [] }
        view.callAsyncJavaScript("window.addScannedPages(pages)", arguments: ["pages": pages], in: nil, in: .page)
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "scan")
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
        var parent: WebView
        private var saved: [ObjectIdentifier: URL] = [:]
        init(_ parent: WebView) { self.parent = parent }

        private func isOurs(_ origin: WKSecurityOrigin) -> Bool { origin.host == parent.url.host }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            if message.name == "scan", isOurs(message.frameInfo.securityOrigin) { parent.scan() }
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if action.shouldPerformDownload { return decisionHandler(.download) }
            if let url = action.request.url, let scheme = url.scheme, ["http", "https"].contains(scheme),
               url.host != parent.url.host {
                UIApplication.shared.open(url)
                return decisionHandler(.cancel)
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, url.scheme == "https" { UIApplication.shared.open(url) }
            return nil
        }

        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(isOurs(origin) ? .grant : .deny)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            let code = (error as NSError).code
            if code == NSURLErrorCancelled || code == 102 { return }
            parent.failed("Could not reach ClauseLens. Check that it is running and that this iPhone is on the same network.")
        }

        func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
            download.delegate = self
        }

        func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                      completionHandler: @escaping (URL?) -> Void) {
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let file = folder.appendingPathComponent(suggestedFilename)
            saved[ObjectIdentifier(download)] = file
            completionHandler(file)
        }

        func downloadDidFinish(_ download: WKDownload) {
            if let file = saved.removeValue(forKey: ObjectIdentifier(download)) { parent.share(file) }
        }
    }
}

/// Apple's document camera finds page edges and straightens each page.
struct Scanner: UIViewControllerRepresentable {
    let done: ([String]) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(done) }
    func makeUIViewController(context: Context) -> VNDocumentCameraViewController {
        let camera = VNDocumentCameraViewController()
        camera.delegate = context.coordinator
        return camera
    }
    func updateUIViewController(_ controller: VNDocumentCameraViewController, context: Context) {}

    final class Coordinator: NSObject, VNDocumentCameraViewControllerDelegate {
        let done: ([String]) -> Void
        init(_ done: @escaping ([String]) -> Void) { self.done = done }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
            done((0..<min(scan.pageCount, 20)).compactMap { Self.jpeg(scan.imageOfPage(at: $0)) })
        }
        func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) { done([]) }
        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) { done([]) }

        private static func jpeg(_ page: UIImage) -> String? {
            let scale = min(1, 2000 / max(page.size.width, page.size.height))
            let size = CGSize(width: page.size.width * scale, height: page.size.height * scale)
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let small = UIGraphicsImageRenderer(size: size, format: format).image { _ in page.draw(in: CGRect(origin: .zero, size: size)) }
            return small.jpegData(compressionQuality: 0.8)?.base64EncodedString()
        }
    }
}

struct ShareSheet: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
