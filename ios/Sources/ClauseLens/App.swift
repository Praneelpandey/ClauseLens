import SwiftUI
import VisionKit
import WebKit

@main
struct ClauseLensApp: App {
    var body: some Scene { WindowGroup { RootView() } }
}

private let desk = Color(red: 0.875, green: 0.902, blue: 0.945)
private let ink = Color(red: 0.09, green: 0.149, blue: 0.361)
private let mark = Color(red: 1, green: 0.831, blue: 0.231)
private let thread = Color(red: 0.831, green: 0.078, blue: 0.184)

struct RootView: View {
    @AppStorage("server") private var server = ""
    @State private var problem = ""
    @State private var scanning = false
    @State private var scans: [String] = []
    @State private var shared: SharedFile?
    @State private var top = mark
    @State private var loading = true

    var body: some View {
        ZStack {
            VStack(spacing: 0) { top; desk }.ignoresSafeArea()
            if let url = URL(string: server), url.host != nil {
                WebView(url: url, scans: $scans, scan: { scanning = true }, share: { shared = SharedFile(url: $0) },
                        top: { top = $0 }, loading: { loading = $0 },
                        failed: { problem = $0; top = mark; server = "" })
                    .ignoresSafeArea(edges: .bottom)
                if loading { Opening() }
            } else {
                Connect(problem: problem) { problem = ""; loading = true; server = $0 }
            }
        }
        .preferredColorScheme(.light)
        // A check can take two minutes, so keep the screen awake while the app is open.
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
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

struct Wordmark: View {
    var body: some View {
        HStack(spacing: 7) {
            Text("Clause")
            Thread().stroke(thread, style: StrokeStyle(lineWidth: 4, lineCap: .round)).frame(width: 34, height: 11)
            Text("Lens")
        }
        .font(.title.bold()).accessibilityElement(children: .ignore).accessibilityLabel("ClauseLens")
    }

    struct Thread: Shape {
        func path(in rect: CGRect) -> Path {
            var path = Path()
            path.move(to: CGPoint(x: rect.minX, y: rect.minY))
            path.addQuadCurve(to: CGPoint(x: rect.maxX, y: rect.minY), control: CGPoint(x: rect.midX, y: rect.maxY * 2))
            return path
        }
    }
}

struct Opening: View {
    var body: some View {
        VStack(spacing: 22) { Wordmark(); ProgressView().tint(ink) }
            .foregroundStyle(ink).frame(maxWidth: .infinity, maxHeight: .infinity).background(mark.ignoresSafeArea())
    }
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
            Wordmark()
            Text("AI that finds the traps in your agreement before you sign").font(.largeTitle.weight(.heavy))
            Text("Enter the ClauseLens address shown on your computer.")
            TextField("192.168.1.5:8800", text: $address)
                .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                .padding(14).background(.white, in: RoundedRectangle(cornerRadius: 8))
                .onSubmit { if let normalized { open(normalized) } }
            if !problem.isEmpty { Text(problem).padding(14).frame(maxWidth: .infinity, alignment: .leading).background(.white, in: RoundedRectangle(cornerRadius: 8)) }
            Button { if let normalized { open(normalized) } } label: {
                Text("Open ClauseLens").bold().frame(maxWidth: .infinity).padding(.vertical, 8)
            }.buttonStyle(.borderedProminent).tint(ink).disabled(normalized == nil)
        }
        .foregroundStyle(ink).padding(24).frame(maxWidth: .infinity, maxHeight: .infinity).background(mark.ignoresSafeArea())
    }
}

struct WebView: UIViewRepresentable {
    let url: URL
    @Binding var scans: [String]
    let scan: () -> Void
    let share: (URL) -> Void
    let top: (Color) -> Void
    let loading: (Bool) -> Void
    let failed: (String) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.userContentController.add(context.coordinator, name: "scan")
        config.userContentController.add(context.coordinator, name: "print")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.contentInsetAdjustmentBehavior = .never
        context.coordinator.watch(view)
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
        view.configuration.userContentController.removeScriptMessageHandler(forName: "print")
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
        var parent: WebView
        private var saved: [ObjectIdentifier: URL] = [:]
        private var tint: NSKeyValueObservation?
        init(_ parent: WebView) { self.parent = parent }

        func watch(_ view: WKWebView) {
            tint = view.observe(\.themeColor, options: [.new]) { [weak self] view, _ in
                let color = view.themeColor
                DispatchQueue.main.async { if let color { self?.parent.top(Color(uiColor: color)) } }
            }
        }

        private func printReport(_ view: WKWebView) {
            let info = UIPrintInfo(dictionary: nil)
            info.jobName = "ClauseLens report"
            let sheet = UIPrintInteractionController.shared
            sheet.printInfo = info
            sheet.printFormatter = view.viewPrintFormatter()
            sheet.present(animated: true)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { parent.loading(false) }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { parent.loading(true); webView.reload() }

        private func isOurs(_ origin: WKSecurityOrigin) -> Bool { origin.host == parent.url.host }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard isOurs(message.frameInfo.securityOrigin) else { return }
            if message.name == "scan" { parent.scan() }
            if message.name == "print", let view = message.webView { printReport(view) }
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
