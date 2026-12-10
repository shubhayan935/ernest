import AppKit
import CoreGraphics

let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)

let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ hex: Int, alpha: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: CGFloat(hex >> 16) / 255,
            green: CGFloat(hex >> 8 & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: alpha)
}

func draw(size: Int) -> CGImage {
    let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                            bytesPerRow: 0, space: rgb,
                            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let scale = CGFloat(size) / 1024
    context.scaleBy(x: scale, y: scale)
    let tile = CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824),
                      cornerWidth: 190, cornerHeight: 190, transform: nil)
    context.saveGState()
    context.setShadow(offset: CGSize(width: 0, height: -10), blur: 24 * scale, color: color(0x000000, alpha: 0.28))
    context.setFillColor(color(0xF7F7F5))
    context.addPath(tile)
    context.fillPath()
    context.restoreGState()
    context.addPath(tile)
    context.setStrokeColor(color(0xD6D6D1))
    context.setLineWidth(4)
    context.strokePath()

    let logoScale = 566.0 / 356
    context.setFillColor(color(0x37352F))
    for (distance, count, weight) in [(158.0, 18, 1.0), (106.0, 12, 0.9), (53.0, 6, 0.75), (0.0, 1, 0.42)] {
        for index in 0..<count {
            let angle = -.pi / 2 + Double(index) * 2 * .pi / Double(count)
            let x = distance * cos(angle)
            let y = distance * sin(angle)
            let radius = (6 + 13 * pow((160 - y) / 320, 0.75)) * weight * logoScale
            context.fillEllipse(in: CGRect(x: 512 + x * logoScale - radius,
                                           y: 512 - y * logoScale - radius,
                                           width: radius * 2, height: radius * 2))
        }
    }
    return context.makeImage()!
}

for points in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let suffix = scale == 2 ? "@2x" : ""
        let bitmap = NSBitmapImageRep(cgImage: draw(size: points * scale))
        let png = bitmap.representation(using: .png, properties: [:])!
        try png.write(to: output.appendingPathComponent("icon_\(points)x\(points)\(suffix).png"))
    }
}
