import Foundation

/// The app this helper belongs to, as macOS shows the helper: "Bloom Computer Use" belongs to Bloom.
public enum OwnAppName {
    public static let current: String = {
        let shown = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? ""
        let suffix = " Computer Use"
        return shown.hasSuffix(suffix) ? String(shown.dropLast(suffix.count)) : "Orca"
    }()

    public static func named(_ text: String) -> String {
        text.replacingOccurrences(of: "Orca", with: current)
    }
}
