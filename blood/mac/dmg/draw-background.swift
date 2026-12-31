// Draws the background of the DMG window like the light tile of Bloom's brand kit: its pale light, its ink and its word.
//   swift blood/mac/dmg/draw-background.swift FOLDER      (the result is in git)
import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let size = NSSize(width: 560, height: 380)
// The word from Bloom-light-icon-wordmark.svg of the kit, as an outline.
let word = NSImage(contentsOf: URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("wordmark.svg"))!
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
  NSGradient(colors: [colour(0xFFF4F2), colour(0xFCFCFC), colour(0xF3F5F8), colour(0xE6EBF0)], atLocations: [0, 0.3, 0.6, 1], colorSpace: .sRGB)!
    .draw(in: NSRect(origin: .zero, size: size), angle: -55)
  word.draw(in: NSRect(x: 280 - 47, y: 316, width: 94, height: 26))
  // An arrow between the two icons; Finder writes the names below them.
  let arrow = NSBezierPath()
  arrow.move(to: NSPoint(x: 260, y: 182))
  arrow.line(to: NSPoint(x: 300, y: 182))
  arrow.move(to: NSPoint(x: 293, y: 189))
  arrow.line(to: NSPoint(x: 301, y: 182))
  arrow.line(to: NSPoint(x: 293, y: 175))
  arrow.lineWidth = 2
  arrow.lineCapStyle = .round
  arrow.lineJoinStyle = .round
  colour(0x0F172A, 0.35).setStroke()
  arrow.stroke()
  let middle = NSMutableParagraphStyle()
  middle.alignment = .center
  ("Drag it to Applications" as NSString).draw(
    in: NSRect(x: 0, y: 44, width: 560, height: 20),
    withAttributes: [.font: NSFont.systemFont(ofSize: 13), .foregroundColor: colour(0x0F172A, 0.6), .paragraphStyle: middle])
  NSGraphicsContext.restoreGraphicsState()
  let name = scale == 1 ? "background.png" : "background@2x.png"
  try! image.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
}
