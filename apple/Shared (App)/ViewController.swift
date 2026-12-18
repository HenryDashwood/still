import SwiftUI
#if os(macOS)
import SafariServices
typealias PlatformViewController = NSViewController
#else
import UIKit
typealias PlatformViewController = UIViewController
#endif

final class ViewController: PlatformViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        #if os(iOS)
        let host = UIHostingController(rootView: SetupView())
        #else
        let host = NSHostingController(rootView: SetupView())
        #endif
        addChild(host)
        host.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(host.view)
        NSLayoutConstraint.activate([
            host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            host.view.topAnchor.constraint(equalTo: view.topAnchor),
            host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        #if os(iOS)
        host.didMove(toParent: self)
        #endif
    }
}

private struct SetupView: View {
    @Environment(\.colorScheme) private var scheme
    private var accent: Color { scheme == .dark ? .mint : Color(red: 0.04, green: 0.43, blue: 0.34) }

    #if os(macOS)
    private let identifier = "com.henrydashwood.Still.Extension"
    @State private var enabled: Bool?
    @State private var settingsError = false

    private func checkState() {
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: identifier) { state, _ in
            let current = state?.isEnabled
            DispatchQueue.main.async { enabled = current }
        }
    }
    #endif

    var body: some View {
        GeometryReader { geometry in
            ScrollView {
                VStack(spacing: 18) {
                    HStack(spacing: 10) {
                        Image("LargeIcon").resizable().frame(width: 48, height: 48).accessibilityHidden(true)
                        Text("Still").font(.system(size: 44, weight: .bold, design: .serif))
                    }
                    Text("Choose what appears in your Facebook, Instagram, X and YouTube feeds in Safari.")
                        .multilineTextAlignment(.center).foregroundStyle(.secondary).frame(maxWidth: 330)
                    VStack(alignment: .leading, spacing: 16) {
                        #if os(iOS)
                        step(1, "Enable Still", "Open Settings → Apps → Safari → Extensions → Still. On iOS 17, Safari is directly under Settings.")
                        #else
                        step(1, "Enable Still", enabled == true ? "Still is enabled in Safari." : "Select Still in Safari’s Extensions settings.")
                        Button("Open Safari Settings…") {
                            SFSafariApplication.showPreferencesForExtension(withIdentifier: identifier) { error in
                                let failed = error != nil
                                DispatchQueue.main.async { settingsError = failed }
                            }
                        }.padding(.leading, 38)
                        if settingsError { Text("Open Safari settings manually and select Extensions.") }
                        #endif
                        Divider()
                        step(2, "Allow website access", "Allow Still on facebook.com, instagram.com, x.com and youtube.com, then reload any open tabs for those sites.")
                        Divider()
                        step(3, "Choose what to block", "Open Still from Safari’s extensions menu. Keep inline videos, hide them too, or turn on Following only to hide Instagram suggestions.")
                    }
                    .padding(20)
                    .background(.quaternary.opacity(0.5), in: RoundedRectangle(cornerRadius: 20))
                    HStack(spacing: 28) {
                        Link("Privacy policy", destination: URL(string: "https://github.com/HenryDashwood/still/blob/master/PRIVACY.md")!)
                        Link("Support", destination: URL(string: "https://github.com/HenryDashwood/still/issues")!)
                    }.font(.callout)
                }
                .frame(maxWidth: 420)
                .padding(24)
                .frame(maxWidth: .infinity, minHeight: geometry.size.height)
            }
        }
        .tint(accent)
        #if os(macOS)
        .onAppear(perform: checkState)
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in checkState() }
        #endif
    }

    private func step(_ number: Int, _ title: String, _ detail: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Text(String(number)).font(.headline).foregroundStyle(accent)
                .frame(width: 26, height: 26).background(accent.opacity(0.12), in: Circle())
            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.headline)
                Text(detail).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}
