// bobine-sim-helper (fiche 337, ADR-0087) : une aide par simulateur, JSON une ligne par message.
// stdin : requêtes `{"id":1,"op":"tap",...}` ; stdout : `hello`, puis réponses par identifiant ;
// stderr : journal. La fermeture de stdin ou l'arrêt du simulateur termine l'aide.
import CSimBridge
import Foundation
import HelperCore
import IdbSubset

let protocolVersion = 3
let helperVersion = "0.3.0"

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
  case "--keymap":
    // Table d'une disposition (fiche 338), sans simulateur : JSON sur stdout, puis sortie.
    let id = arguments.next() ?? ""
    do {
      let data = try KeyLayout.json(id: id, table: KeyLayout.table(layoutData: KeyLayout.layoutData(id: id)))
      FileHandle.standardOutput.write(data)
      FileHandle.standardOutput.write(Data([0x0A]))
      exit(0)
    } catch {
      log("\(error)")
      exit(65)
    }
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

// MARK: - Xcode

/// DTUHID n'existe que depuis CoreSimulator 1155.4 (Xcode 27) ; avant, il faudrait Indigo (non fait).
let firstDTUHIDCoreSimulator = "1155.4"
let coreSimulatorVersion = BSDevice.coreSimulatorVersion
guard let coreSimulatorVersion,
  coreSimulatorVersion.compare(firstDTUHIDCoreSimulator, options: .numeric) != .orderedAscending
else {
  emit([
    "type": "fatal", "code": "needs-xcode-27",
    "message": "The native simulator engine needs Xcode 27 (CoreSimulator \(firstDTUHIDCoreSimulator) or later); found \(coreSimulatorVersion ?? "none")",
  ])
  exit(69)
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
if ProcessInfo.processInfo.environment["BOBINE_SIM_NO_FRAMES"] == nil { screen.start() }
let stream = FrameStream(screen: screen)
// Enregistrement vidéo (fiche 342) : une fin non demandée (limite, encodeur) est dite à Bobine.
let recorder = Recorder(screen: screen)
recorder.onEnded = { result in
  var message = result
  message["type"] = "recordEnded"
  emit(message)
}
/// Sortie de l'aide : un enregistrement en cours est fini d'abord (fichier lisible jusqu'au bout).
/// Une seule fois : SIGTERM, fin de l'entrée et arrêt du simulateur peuvent arriver ensemble ; le
/// verrou pris n'est jamais rendu, un second appel attend la sortie du premier.
let exitLock = NSLock()
func exitAfterRecording(_ code: Int32) -> Never {
  exitLock.lock()
  recorder.finishBeforeExit()
  exit(code)
}
// SIGTERM (arrêt du groupe par Bobine, 3 s avant SIGKILL) : fin propre de l'enregistrement.
signal(SIGTERM, SIG_IGN)
let terminationSource = DispatchSource.makeSignalSource(signal: SIGTERM, queue: DispatchQueue(label: "bobine.signals"))
terminationSource.setEventHandler {
  log("SIGTERM: exiting")
  exitAfterRecording(0)
}
terminationSource.resume()
let touch = Touch(device: device, screen: screen)
let pixels = device.screenPixels
let scale = Double(device.screenScale)
// Lecture de l'écran (fiche 340) : la racine lue doit couvrir l'écran annoncé par `hello`.
let screenReader = ScreenReader(
  device: device,
  screen: scale > 0 ? ScreenSize(width: Double(pixels.width) / scale, height: Double(pixels.height) / scale) : nil)

let stateQueue = DispatchQueue(label: "bobine.state")
device.onStateChange(on: stateQueue) { state in
  if state != 3 {
    log("simulator left the booted state (\(state)): exiting")
    exitAfterRecording(0)
  }
}

emit([
  "type": "hello", "protocol": protocolVersion, "helper": helperVersion,
  "coreSimulator": coreSimulatorVersion, "hid": "dtuhid", "frames": screen.callbacksActive,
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

struct BadRequest: Error, CustomStringConvertible {
  let description: String
}

func required(_ request: [String: Any], _ prefix: String = "") throws -> CGPoint {
  guard let p = point(request, prefix) else { throw BadRequest(description: "missing \(prefix)x/\(prefix)y") }
  return p
}

/// Un geste : rend `settled` (l'écran a changé après lui) et le temps attendu.
func gesture(_ op: String, _ request: [String: Any]) throws -> [String: Any] {
  // Attente d'un changement d'écran après le geste : 100 ms par défaut, 0 à 2000 ms sur demande.
  touch.settleTimeout = min(max(number(request, "settleMs") ?? 100, 0), 2000) / 1000
  switch op {
  case "tap":
    return try touch.tap(required(request), hold: number(request, "hold") ?? 0).result
  case "swipe":
    return try touch.swipe(
      from: required(request, "from_"), to: required(request, "to_"), duration: number(request, "duration") ?? 0.3
    ).result
  case "touchDown":
    try touch.down(required(request))
  case "touchMove":
    try touch.move(required(request))
  case "touchUp":
    try touch.up(required(request))
  case "typeKeys":
    // `keys` : frappes traduites par Bobine pour la disposition de l'appareil (fiche 338) ;
    // `text` : clavier américain.
    if let keys = request["keys"] as? String { return try touch.type(KeyStroke.parse(keys)).result }
    guard let text = request["text"] as? String else { throw BadRequest(description: "missing text") }
    return try touch.type(text).result
  case "paste":
    return try touch.paste().result
  case "button":
    guard let name = request["button"] as? String else { throw BadRequest(description: "missing button") }
    return try touch.button(name).result
  case "forget":
    touch.forgetContact()
  default:
    break
  }
  return [:]
}

let gestureOps: Set<String> = ["tap", "swipe", "touchDown", "touchMove", "touchUp", "typeKeys", "paste", "button", "forget"]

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
  case "videoStart":
    let streamId = (request["stream"] as? NSNumber)?.intValue ?? 1
    stream.start(
      id: streamId, fps: number(request, "fps") ?? 30, scale: number(request, "scale") ?? 0.5,
      quality: number(request, "quality") ?? 0.7)
    reply(id)
  case "describe":
    // Lecture de l'écran (fiche 340) : file à part, une lecture à la fois.
    screenReader.queue.async {
      do {
        let read = try screenReader.describe()
        reply(id, ["elements": read.elements, "truncated": read.truncated])
      } catch let error as AccessibilityReadError {
        fail(id, code: error.code, error.description)
      } catch let error as NSError
        where error.domain == BSAccessibilityErrorDomain
        && (error.code == BSAccessibilityTimeout || error.code == BSAccessibilityNoAnswer)
      {
        // Service muet ou réponse inexploitable en cours de lecture : la lecture s'arrête (jamais
        // un arbre à moitié rempli) ; passager, comme un délai dépassé.
        fail(id, code: "accessibility-timeout", error.localizedDescription)
      } catch {
        fail(id, code: "accessibility-unavailable", error.localizedDescription)
      }
    }
  case "recordStart":
    // Enregistrement vidéo (fiche 342) : fichier neuf dans le dossier des vidéos (bac à sable).
    guard let path = request["path"] as? String, path.hasPrefix("/"), path.hasSuffix(".mp4") else {
      return fail(id, code: "bad-request", "missing or invalid path (absolute, .mp4)")
    }
    captureQueue.async {
      do {
        reply(id, try recorder.start(path: path, maxSeconds: number(request, "maxSeconds")))
      } catch let error as RecordError {
        fail(id, code: error.code, error.description)
      } catch {
        fail(id, code: "record-unavailable", "\(error)")
      }
    }
  case "recordStop":
    captureQueue.async {
      do {
        reply(id, try recorder.stop())
      } catch let error as RecordError {
        fail(id, code: error.code, error.description)
      } catch {
        fail(id, code: "internal", "\(error)")
      }
    }
  case "videoStop":
    stream.stop(id: (request["stream"] as? NSNumber)?.intValue)
    reply(id)
  case _ where gestureOps.contains(op):
    gestureQueue.async {
      do {
        reply(id, try gesture(op, request))
      } catch let error as BadRequest {
        fail(id, code: "bad-request", error.description)
      } catch let error as KeyboardError {
        fail(id, code: "bad-request", error.description)
      } catch let error as KeyLayoutError {
        fail(id, code: "bad-request", error.description)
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
  exitAfterRecording(0)
}
reader.start()

// Connexion tactile ouverte d'avance (le premier geste ne la paie pas).
gestureQueue.async {
  do { try touch.prepare() } catch { log("touch service not ready yet: \(error)") }
}
// Lecture de l'écran préparée d'avance : cadriciel chargé, accessibilité de l'appareil mise en route.
screenReader.queue.async {
  do { try screenReader.prepare() } catch { log("accessibility not available: \(error)") }
}

dispatchMain()
