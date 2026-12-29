// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "ClauseLens",
    platforms: [.iOS(.v17)],
    products: [.library(name: "ClauseLens", targets: ["ClauseLens"])],
    targets: [.target(name: "ClauseLens")],
    swiftLanguageModes: [.v5]
)
