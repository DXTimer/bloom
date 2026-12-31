// Draws the background of the DMG window, in the colours of Bloom's Studio look.
//   swift blood/mac/dmg/draw-background.swift FOLDER      (the result is in git)
import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let size = NSSize(width: 560, height: 380)
func colour(_ hex: Int, _ alpha: CGFloat = 1) -> NSColor {
  NSColor(srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: alpha)
}
for scale in [1, 2] {
  let image = NSBitmapImageRep(
    bitmapDataPlanes: nil, pixelsWide: 560 * scale, pixelsHigh: 380 * scale, bitsPerSample: 8, samplesPerPixel: 4,
    hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  image.size = size
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: image)
  NSGradient(starting: colour(0xF6F3EF), ending: colour(0xECE6DE))!.draw(in: NSRect(origin: .zero, size: size), angle: -90)
  // An arrow between the two icons; Finder writes the names below them.
  let arrow = NSBezierPath()
  arrow.move(to: NSPoint(x: 252, y: 210))
  arrow.line(to: NSPoint(x: 306, y: 210))
  arrow.move(to: NSPoint(x: 296, y: 220))
  arrow.line(to: NSPoint(x: 307, y: 210))
  arrow.line(to: NSPoint(x: 296, y: 200))
  arrow.lineWidth = 2.5
  arrow.lineCapStyle = .round
  arrow.lineJoinStyle = .round
  colour(0xB15624, 0.75).setStroke()
  arrow.stroke()
  let middle = NSMutableParagraphStyle()
  middle.alignment = .center
  ("Drag Bloom to Applications" as NSString).draw(
    in: NSRect(x: 0, y: 62, width: 560, height: 20),
    withAttributes: [.font: NSFont.systemFont(ofSize: 13), .foregroundColor: colour(0x6B625A), .paragraphStyle: middle])
  NSGraphicsContext.restoreGraphicsState()
  let name = scale == 1 ? "background.png" : "background@2x.png"
  try! image.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
}
