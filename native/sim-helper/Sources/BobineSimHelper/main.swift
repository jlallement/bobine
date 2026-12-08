// bobine-sim-helper (fiche 337, ADR-0087) : une aide par simulateur, JSON une ligne par message.
// stdin : requêtes `{"id":1,"op":"tap",...}` ; stdout : `hello`, puis réponses par identifiant ;
// stderr : journal. La fermeture de stdin ou l'arrêt du simulateur termine l'aide.
import CSimBridge
import Foundation
import IdbSubset

let protocolVersion = 1
let helperVersion = "0.1.0-proof"

func log(_ message: String) {
  FileHandle.standardError.write(Data("[sim-helper] \(message)\n".utf8))
}

// MARK: - Sortie

let outputLock = NSLock()
func emit(_ object: [String: Any]) {
  guard let data = try? JSONSerialization.data(withJSONObject: object, options: [.withoutEscapingSlashes]) else { return }
  outputLock.withLock {
    FileHandle.standardOutput.write(data)
    FileHandle.standardOutput.write(Data([0x0A]))
  }
}

func reply(_ id: Any?, _ result: [String: Any] = [:]) {
  var message = result
  message["id"] = id ?? NSNull()
  message["ok"] = true
  emit(message)
}

func fail(_ id: Any?, code: String, _ message: String) {
  emit(["id": id ?? NSNull(), "ok": false, "error": ["code": code, "message": message]])
}

// MARK: - Arguments

var udid: String?
var developerDir = ProcessInfo.processInfo.environment["DEVELOPER_DIR"] ?? "/Applications/Xcode.app/Contents/Developer"
var arguments = CommandLine.arguments.dropFirst().makeIterator()
while let argument = arguments.next() {
  switch argument {
  case "--udid": udid = arguments.next()
  case "--developer-dir": developerDir = arguments.next() ?? developerDir
  case "--version":
    print("{\"helper\":\"\(helperVersion)\",\"protocol\":\(protocolVersion)}")
    exit(0)
  default: break
  }
}
guard let udid else {
  log("usage: bobine-sim-helper --udid <UDID> [--developer-dir <dir>]")
  exit(64)
}

// MARK: - Appareil

let device: BSDevice
do {
  device = try BSDevice.openUDID(udid, developerDir: developerDir)
} catch {
  emit(["type": "fatal", "code": "not-found", "message": error.localizedDescription])
  exit(66)
}
guard device.state == 3 else {
  emit(["type": "fatal", "code": "not-booted", "message": "The simulator \(udid) is not booted"])
  exit(69)
}
let screen = Screen(device: device)
let touch = Touch(device: device)
let pixels = device.screenPixels
let scale = Double(device.screenScale)

let stateQueue = DispatchQueue(label: "bobine.state")
device.onStateChange(on: stateQueue) { state in
  if state != 3 {
    log("simulator left the booted state (\(state)): exiting")
    exit(0)
  }
}

emit([
  "type": "hello", "protocol": protocolVersion, "helper": helperVersion,
  "coreSimulator": BSDevice.coreSimulatorVersion ?? NSNull(), "hid": "dtuhid",
  "screen": ["width": pixels.width / CGFloat(scale), "height": pixels.height / CGFloat(scale), "scale": scale],
])

// MARK: - Requêtes

/// Gestes : dans l'ordre d'arrivée, sur une file à part (une capture ne les attend pas).
let gestureQueue = DispatchQueue(label: "bobine.gestures", qos: .userInteractive)
let captureQueue = DispatchQueue(label: "bobine.capture", qos: .userInteractive, attributes: .concurrent)

func number(_ request: [String: Any], _ key: String) -> Double? {
  (request[key] as? NSNumber)?.doubleValue
}

func point(_ request: [String: Any], _ prefix: String = "") -> CGPoint? {
  guard let x = number(request, prefix + "x"), let y = number(request, prefix + "y") else { return nil }
  return CGPoint(x: x, y: y)
}

func handle(_ request: [String: Any]) {
  let id = request["id"]
  guard let op = request["op"] as? String else { return fail(id, code: "bad-request", "missing op") }
  switch op {
  case "ping":
    reply(id)
  case "screenshot":
    captureQueue.async {
      do {
        let format = (request["format"] as? String) ?? "jpeg"
        let data = try screen.encoded(format: format, quality: number(request, "quality") ?? 0.8)
        reply(id, ["format": format, "data": data.base64EncodedString()])
      } catch {
        fail(id, code: "internal", "\(error)")
      }
    }
  case "tap", "swipe", "touchDown", "touchMove", "touchUp":
    gestureQueue.async {
      do {
        switch op {
        case "tap":
          guard let p = point(request) else { return fail(id, code: "bad-request", "missing x/y") }
          try touch.tap(p, hold: number(request, "hold") ?? 0)
        case "swipe":
          guard let from = point(request, "from_"), let to = point(request, "to_") else {
            return fail(id, code: "bad-request", "missing from_x/from_y/to_x/to_y")
          }
          try touch.swipe(from: from, to: to, duration: number(request, "duration") ?? 0.3)
        case "touchDown":
          guard let p = point(request) else { return fail(id, code: "bad-request", "missing x/y") }
          try touch.down(p)
        case "touchMove":
          guard let p = point(request) else { return fail(id, code: "bad-request", "missing x/y") }
          try touch.move(p)
        default:
          guard let p = point(request) else { return fail(id, code: "bad-request", "missing x/y") }
          try touch.up(p)
        }
        reply(id)
      } catch {
        fail(id, code: "hid-unavailable", "\(error)")
      }
    }
  default:
    fail(id, code: "unsupported", "unsupported op \(op)")
  }
}

let reader = Thread {
  while let line = readLine(strippingNewline: true) {
    guard !line.isEmpty else { continue }
    guard let data = line.data(using: .utf8),
      let request = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    else {
      fail(nil, code: "bad-request", "not a JSON object")
      continue
    }
    handle(request)
  }
  log("stdin closed: exiting")
  exit(0)
}
reader.start()

// Connexion tactile ouverte d'avance (le premier geste ne la paie pas).
gestureQueue.async {
  do { try touch.prepare() } catch { log("touch service not ready yet: \(error)") }
}

dispatchMain()
