// The drawing work of make-icons.sh, which compiles and runs it.
//   art label TEXT light|dark OUT.png     the label of Bloom Dev and the test copies; without text only its shape
//   art canvas TILE.png SIDE INSET OUT    a tile in the middle of a canvas, INSET free around it, with a soft shadow
//   art shrink IN.png SIDE OUT.png
//   art over ICON.png LABEL.png OUT.png   the label on a finished icon, whose tile is 824 of its 1024
//   art mono FLOWER.svg 1X.png 2X.png OUT.svg      the flower in one colour, for the menu bar and inside the app
import AppKit

struct Picture {
  let side: Int
  var at: [Double]  // red, green, blue, alpha from 0 to 1, colours not multiplied by alpha

  init(side: Int) {
    self.side = side
    at = Array(repeating: 0, count: side * side * 4)
  }

  init(file: String) {
    guard let data = NSData(contentsOfFile: file), let source = CGImageSourceCreateWithData(data, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil), image.width == image.height
    else { fatalError("no square picture: \(file)") }
    self.init(side: image.width)
    var bytes = [UInt8](repeating: 0, count: side * side * 4)
    let context = Picture.context(&bytes, side)
    context.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
    for i in 0..<side * side {
      let alpha = Double(bytes[i * 4 + 3]) / 255
      at[i * 4 + 3] = alpha
      for c in 0..<3 where alpha > 0 { at[i * 4 + c] = min(1, Double(bytes[i * 4 + c]) / 255 / alpha) }
    }
  }

  static func context(_ bytes: inout [UInt8], _ side: Int) -> CGContext {
    CGContext(
      data: &bytes, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  }

  /// Averages over the area each new pixel covers, so nothing rings or gets a fringe.
  func resized(to next: Int) -> Picture {
    var out = Picture(side: next)
    let step = Double(side) / Double(next)
    for y in 0..<next {
      for x in 0..<next {
        var sum = [0.0, 0, 0, 0], whole = 0.0
        let (left, top) = (Double(x) * step, Double(y) * step)
        for v in Int(top)..<min(side, Int((top + step).rounded(.up))) {
          let tall = min(Double(v + 1), top + step) - max(Double(v), top)
          for u in Int(left)..<min(side, Int((left + step).rounded(.up))) {
            let part = tall * (min(Double(u + 1), left + step) - max(Double(u), left))
            let from = (v * side + u) * 4
            whole += part
            sum[3] += at[from + 3] * part
            for c in 0..<3 { sum[c] += at[from + c] * at[from + 3] * part }
          }
        }
        let to = (y * next + x) * 4
        out.at[to + 3] = sum[3] / whole
        for c in 0..<3 where sum[3] > 0 { out.at[to + c] = sum[c] / sum[3] }
      }
    }
    return out
  }

  func write(_ file: String) {
    var bytes = [UInt8](repeating: 0, count: side * side * 4)
    for i in 0..<side * side {
      for c in 0..<4 { bytes[i * 4 + c] = UInt8((min(1, max(0, at[i * 4 + c])) * 255).rounded()) }
    }
    let provider = CGDataProvider(data: Data(bytes) as CFData)!
    let image = CGImage(
      width: side, height: side, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: side * 4,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.last.rawValue), provider: provider, decode: nil,
      shouldInterpolate: false, intent: .defaultIntent)!
    try! NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: file))
  }
}

func save(_ side: Int, _ file: String, height: Int? = nil, draw: (CGContext) -> Void) {
  let context = CGContext(
    data: nil, width: side, height: height ?? side, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  draw(context)
  try! NSBitmapImageRep(cgImage: context.makeImage()!).representation(using: .png, properties: [:])!
    .write(to: URL(fileURLWithPath: file))
}

func colour(_ hex: Int, _ alpha: Double = 1) -> CGColor {
  CGColor(srgbRed: Double(hex >> 16) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255, alpha: alpha)
}

func label(_ text: String, dark: Bool, _ file: String) {
  let box = CGRect(x: 332, y: 74, width: 360, height: 136)
  save(1024, file) { context in
    context.addPath(CGPath(roundedRect: box, cornerWidth: 68, cornerHeight: 68, transform: nil))
    context.setFillColor(dark ? colour(0xe3e8f1) : colour(0x26334a))
    context.fillPath()
    let line = CTLineCreateWithAttributedString(
      NSAttributedString(string: text, attributes: [
        .font: NSFont.systemFont(ofSize: 112, weight: .bold), .kern: 8,
        .foregroundColor: NSColor(cgColor: dark ? colour(0x18233a) : colour(0xffffff))!,
      ]))
    let ink = CTLineGetBoundsWithOptions(line, .useGlyphPathBounds)
    context.textPosition = CGPoint(x: box.midX - ink.midX, y: box.midY - ink.midY)
    CTLineDraw(line, context)
  }
}

func canvas(_ tile: Picture, _ side: Int, _ inset: Int, _ file: String) {
  let scale = Double(side) / 1024
  let small = tile.resized(to: side - 2 * inset)
  let part = NSTemporaryDirectory() + "bloom-tile-\(getpid()).png"
  small.write(part)
  defer { try? FileManager.default.removeItem(atPath: part) }
  let image = NSImage(contentsOfFile: part)!.cgImage(forProposedRect: nil, context: nil, hints: nil)!
  save(side, file) { context in
    context.interpolationQuality = .none
    if side > 64 { context.setShadow(offset: CGSize(width: 0, height: -8 * scale), blur: 32 * scale, color: colour(0, 0.25)) }
    context.draw(image, in: CGRect(x: inset, y: inset, width: small.side, height: small.side))
  }
}

func path(_ text: String) -> CGPath {
  let path = CGMutablePath()
  var at = [CGPoint]()
  let scan = Scanner(string: text)
  var command = ""
  while !scan.isAtEnd {
    if let next = scan.scanCharacters(from: .letters) { command = next }
    if command == "Z" { path.closeSubpath(); continue }
    let x = scan.scanDouble()!, y = scan.scanDouble()!
    at.append(CGPoint(x: x, y: y))
    if command == "M" { path.move(to: at.removeFirst()) }
    if command == "C", at.count == 3 { path.addCurve(to: at[2], control1: at[0], control2: at[1]); at = [] }
  }
  return path
}

func over(_ icon: String, _ label: String, _ file: String) {
  let read = { (name: String) in NSImage(contentsOfFile: name)!.cgImage(forProposedRect: nil, context: nil, hints: nil)! }
  save(1024, file) { context in
    context.interpolationQuality = .high
    context.draw(read(icon), in: CGRect(x: 0, y: 0, width: 1024, height: 1024))
    context.draw(read(label), in: CGRect(x: 100, y: 100, width: 824, height: 824))
  }
}

/// The delivered flower in one colour is one shape, so its petals would run together. Here every petal keeps a clear
/// line around it, cut out of the ones behind.
func mono(_ from: String, _ once: String, _ twice: String, _ svg: String) {
  let text = try! String(contentsOfFile: from, encoding: .utf8)
  let found = text.components(separatedBy: "<path d=\"").dropFirst().map { String($0.prefix { $0 != "\"" }) }
  guard found.count == 5 else { fatalError("expected five petals in \(from)") }
  // Delivered from the middle outwards; drawn from the back to the front.
  let petals = [found[3], found[4], found[1], found[2], found[0]]
  let box = petals.map { path($0).boundingBoxOfPath }.reduce(CGRect.null) { $0.union($1) }.insetBy(dx: -6, dy: -6).integral
  let gap = 58.0
  for (file, scale) in [(once, 1.0), (twice, 2.0)] {
    save(Int(22 * scale), file, height: Int(14 * scale)) { context in
      let fit = 14 * scale / box.height
      context.translateBy(x: (22 * scale - box.width * fit) / 2, y: 14 * scale)
      context.scaleBy(x: fit, y: -fit)
      context.translateBy(x: -box.minX, y: -box.minY)
      context.setLineWidth(gap * (scale == 1 ? 1.3 : 1))
      for petal in petals {
        context.setBlendMode(.clear)
        context.addPath(path(petal))
        context.strokePath()
        context.setBlendMode(.normal)
        context.addPath(path(petal))
        context.fillPath()
      }
    }
  }
  let view = "\(Int(box.minX)) \(Int(box.minY)) \(Int(box.width)) \(Int(box.height))"
  let whole = "x=\"\(Int(box.minX))\" y=\"\(Int(box.minY))\" width=\"\(Int(box.width))\" height=\"\(Int(box.height))\""
  var out = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"\(view)\" width=\"\(Int(box.width))\" height=\"\(Int(box.height))\" fill=\"#fff\">\n"
  for (n, petal) in petals.enumerated() {
    let front = petals[(n + 1)...].map { "<path d=\"\($0)\"/>" }.joined()
    if front.isEmpty {
      out += "  <path d=\"\(petal)\"/>\n"
    } else {
      out += "  <mask id=\"m\(n)\" maskUnits=\"userSpaceOnUse\" \(whole)><rect \(whole)/><g fill=\"#000\" stroke=\"#000\" stroke-width=\"\(Int(gap))\">\(front)</g></mask>\n"
      out += "  <g mask=\"url(#m\(n))\"><path d=\"\(petal)\"/></g>\n"
    }
  }
  try! (out + "</svg>\n").write(toFile: svg, atomically: true, encoding: .utf8)
}

let given = Array(CommandLine.arguments.dropFirst())
switch given.first {
case "label": label(given[1], dark: given[2] == "dark", given[3])
case "over": over(given[1], given[2], given[3])
case "canvas": canvas(Picture(file: given[1]), Int(given[2])!, Int(given[3])!, given[4])
case "shrink": Picture(file: given[1]).resized(to: Int(given[2])!).write(given[3])
case "mono": mono(given[1], given[2], given[3], given[4])
default: fatalError("see the top of art.swift")
}
