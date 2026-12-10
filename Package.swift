// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "Ernest",
    platforms: [.macOS(.v14)],
    products: [.executable(name: "Ernest", targets: ["Ernest"])],
    targets: [
        .systemLibrary(name: "CSQLite"),
        .target(name: "ErnestCore", dependencies: ["CSQLite"]),
        .executableTarget(name: "Ernest", dependencies: ["ErnestCore"]),
        .testTarget(name: "ErnestCoreTests", dependencies: ["ErnestCore"]),
    ]
)
