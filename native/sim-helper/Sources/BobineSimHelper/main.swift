// bobine-sim-helper (fiche 337, ADR-0087) : une aide par simulateur, JSON une ligne par message.
// stdin : requêtes `{"id":1,"op":"tap",...}` ; stdout : `hello`, puis réponses par identifiant ;
// stderr : journal. La fermeture de stdin ou l'arrêt du simulateur termine l'aide.
import CSimBridge
import Foundation
import HelperCore
import IdbSubset

let protocolVersion = 4
let helperVersion = "0.4.0"

func log(_ message: String) {
  FileHandle.standardError.write(Data("[sim-helper] \(message)\n".utf8))
}

/// Journal une seule fois par `key` (échec qui se répète à chaque capture ou relecture, m2).
let loggedOnce = LockedBox(Set<String>())
func logOnce(_ key: String, _ message: String) {
  var first = false
  loggedOnce.update { first = $0.insert(key).inserted }
  if first { log("\(message) (said once)") }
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
do {
  try screen.loadScreens()
} catch {
  emit(["type": "fatal", "code": "no-display", "message": "The simulator \(udid) has no readable display: \(error.localizedDescription)"])
  exit(69)
}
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
// Rotation, écrans et charnière (fiche 343).
let control = DeviceControl(device: device, udid: udid)
let displays = DisplayFollower(screen: screen, control: control, touch: touch)
if displays.multiScreen {
  // Écran allumé avant `hello` (le Duo fermé n'affiche que l'écran extérieur).
  do { try displays.follow() } catch { log("displays: lit screen unknown at start: \(error)") }
  screen.onDisplaysMayHaveChanged = { displays.followSoon() }
}
// Lecture de l'écran (fiche 340) : la racine lue doit couvrir l'écran affiché.
let screenReader = ScreenReader(device: device) {
  let view = screen.view()
  return view.width > 0 ? ScreenSize(width: view.width, height: view.height) : nil
}
// Chaque changement de vue (rotation, écran allumé) est dit à Bobine, après `hello`.
let helloSent = LockedBox(false)
screen.onViewChange { view in
  guard helloSent.value else { return }
  var message = view.message
  message["type"] = "screen"
  emit(message)
}

let stateQueue = DispatchQueue(label: "bobine.state")
device.onStateChange(on: stateQueue) { state in
  if state != 3 {
    log("simulator left the booted state (\(state)): exiting")
    exitAfterRecording(0)
  }
}

var helloScreen = screen.view().message
helloScreen["scale"] = screen.scale
helloScreen["displays"] = screen.screenCount
emit([
  "type": "hello", "protocol": protocolVersion, "helper": helperVersion,
  "coreSimulator": coreSimulatorVersion, "hid": "dtuhid", "frames": screen.callbacksActive,
  "screen": helloScreen,
])
helloSent.value = true

// MARK: - Requêtes

/// Gestes : dans l'ordre d'arrivée, sur une file à part (une capture ne les attend pas).
let gestureQueue = DispatchQueue(label: "bobine.gestures", qos: .userInteractive)
let captureQueue = DispatchQueue(label: "bobine.capture", qos: .userInteractive, attributes: .concurrent)
/// Rotation et posture : une à la fois, à part des gestes.
let controlQueue = DispatchQueue(label: "bobine.control", qos: .userInitiated)

/// Rotation ou posture en cours, et enregistrement qui démarre (fiche 343, relecture M2-M3) : vérifiés
/// et posés ensemble sous un seul verrou, à l'arrivée de la requête (dans l'ordre reçu). Une rotation
/// ne se met jamais en file derrière une autre : elle est refusée ; un enregistrement ne démarre pas
/// pendant qu'elle tourne, ni elle pendant qu'il démarre ou tourne.
final class TurnGate: @unchecked Sendable {
  private let lock = NSLock()
  private var turning = false
  private var recordStarting = false

  /// Réserve pour une rotation ou une posture ; rend le code du refus, sinon `nil`.
  func beginTurn() -> String? {
    lock.withLock {
      if turning { return "turning" }
      if recordStarting || recorder.recording { return "recording" }
      turning = true
      return nil
    }
  }

  func endTurn() { lock.withLock { turning = false } }

  /// Réserve pour démarrer un enregistrement ; `false` pendant une rotation ou une posture.
  func beginRecord() -> Bool {
    lock.withLock {
      if turning { return false }
      recordStarting = true
      return true
    }
  }

  func endRecordStart() { lock.withLock { recordStarting = false } }

  var isTurning: Bool { lock.withLock { turning } }
}
let gate = TurnGate()

/// Gestes dont les points dépendent du sens de l'écran : refusés pendant une rotation ou une posture.
let pointedOps: Set<String> = ["tap", "swipe", "touchDown", "touchMove"]

/// Rotation ou posture, une fois l'appareil réservé : refusée si un doigt est posé (les gestes déjà
/// en file passent d'abord) ; la réservation est rendue à la fin, réussie ou non.
func turn(_ id: Any?, failure: String, _ act: @escaping () throws -> [String: Any]) {
  if let refused = gate.beginTurn() {
    return fail(id, code: refused, refused == "turning"
      ? "a rotation or posture change is already in progress"
      : "cannot rotate or change the posture while recording")
  }
  controlQueue.async {
    defer { gate.endTurn() }
    if gestureQueue.sync(execute: { touch.hasContact }) {
      return fail(id, code: "touching", "a finger is down on the screen: lift it first")
    }
    do {
      reply(id, try act())
    } catch let error as PostureError {
      fail(id, code: error.code, error.description)
    } catch {
      fail(id, code: "control-unavailable", "\(failure): \(error)")
    }
  }
}

/// Attente bornée du changement de l'interface après une rotation : ≈ 20 à 70 ms d'habitude, plus de
/// 2 s relevé une fois juste après le démarrage de l'aide (2026-12-09).
let rotationTimeout: TimeInterval = 2.5

/// Tourne l'appareil, puis attend que l'interface suive, au plus `rotationTimeout` : une app qui
/// refuse de tourner n'est pas une erreur, `changed` le dit.
func rotate(_ direction: String) throws -> [String: Any] {
  let before = screen.view()
  var sequence = screen.viewSequence
  let orientation = try control.rotate(direction)
  let deadline = ProcessInfo.processInfo.systemUptime + rotationTimeout
  while screen.view().rotation == before.rotation, screen.waitForView(after: sequence, until: deadline) {
    sequence = screen.viewSequence
  }
  let after = screen.view()
  let changed = after.rotation != before.rotation
  // L'interface a changé : iOS anime encore la rotation ≈ 0,5 s ; la main revient au repos de
  // l'écran (au plus 1,5 s), pour qu'une capture ou une lecture qui suit le voie tourné.
  let settled = changed ? screen.waitForQuiet(quiet: 0.2, timeout: 1.5) : (quiet: true, waited: 0)
  return [
    "orientation": orientation, "changed": changed, "settled": settled.quiet,
    "settleMs": (settled.waited * 1000).rounded(), "screen": after.message,
  ]
}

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
        // Duo : la charnière a pu bouger hors de Bobine (aucun rappel ne le dit) : écran allumé relu.
        displays.followOrLog("screenshot")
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
        displays.followOrLog("describe")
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
    // Pendant une rotation ou une posture, la vidéo prendrait la taille de l'ancien écran (M3).
    guard gate.beginRecord() else {
      return fail(id, code: "turning", "cannot start recording while the screen turns (rotation or posture)")
    }
    captureQueue.async {
      defer { gate.endRecordStart() }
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
  case "rotate":
    guard let direction = request["direction"] as? String, direction == "left" || direction == "right" else {
      return fail(id, code: "bad-request", "direction: left or right")
    }
    // L'enregistrement garde sa taille : Bobine refuse déjà, l'aide aussi (fiche 343).
    turn(id, failure: "rotation failed (simulator orientation service)") { try rotate(direction) }
  case "posture":
    guard let name = request["posture"] as? String, let posture = Posture(rawValue: name) else {
      return fail(id, code: "bad-request", "posture: closed, half_open or open")
    }
    turn(id, failure: "posture change failed (simulator hinge or display service)") {
      try displays.posture(posture)
    }
  case "videoStop":
    stream.stop(id: (request["stream"] as? NSNumber)?.intValue)
    reply(id)
  case _ where gestureOps.contains(op):
    if pointedOps.contains(op), gate.isTurning {
      return fail(id, code: "turning", "the screen is turning (rotation or posture): try again once it is done")
    }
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
// Charnière : connexion ouverte d'avance (son service naît avec elle).
if displays.multiScreen {
  controlQueue.async {
    do { try control.prepareHinge() } catch { log("hinge not ready yet: \(error)") }
  }
}
// Lecture de l'écran préparée d'avance : cadriciel chargé, accessibilité de l'appareil mise en route.
screenReader.queue.async {
  do { try screenReader.prepare() } catch { log("accessibility not available: \(error)") }
}

dispatchMain()
