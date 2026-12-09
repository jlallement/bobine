/**
 * Fichier d'un enregistrement vidéo du simulateur (fiche 342, ADR-0091) : son nom, son dossier, la
 * place sur le disque, et ce qu'il reste de lisible dans un MP4 fragmenté interrompu.
 */
import { open, rm, statfs } from 'node:fs/promises'
import path, { type PlatformPath } from 'node:path'

/** Place libre exigée pour démarrer un enregistrement (5 min d'iPhone font ≈ 270 Mo). */
export const MIN_FREE_BYTES = 1024 ** 3

/**
 * Dossier des vidéos : `<Vidéos>/Bobine`. Hors app installée seulement (essais), et seulement un
 * dossier absolu d'au moins deux niveaux : `BOBINE_RECORDINGS_DIR`. Ce dossier est le seul où le
 * bac à sable de l'aide écrit (`REC`) : jamais `/`, `/Users` ni un chemin relatif ; jamais dans
 * l'app installée (comme `BOBINE_SIM_HELPER`).
 */
export function recordingsDir(
  videos: string,
  env: NodeJS.ProcessEnv = process.env,
  packaged = false,
  paths: PlatformPath = path
): string {
  const fallback = paths.join(videos, 'Bobine')
  const override = env['BOBINE_RECORDINGS_DIR']
  if (packaged || !override || !paths.isAbsolute(override)) return fallback
  const dir = paths.resolve(override)
  // Niveaux comptés sous la racine : `/`, `C:\` ou `\\serveur\partage\` (qui contient déjà deux noms).
  const below = dir.slice(paths.parse(dir).root.length).split(paths.sep).filter(Boolean)
  return below.length >= 2 ? dir : fallback
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Nom du fichier : `Bobine <appareil> <AAAA-MM-JJ HH.MM.SS>.mp4` (heure locale), sans caractère
 * qu'un système de fichiers refuse ; `suffix` (` 2`, ` 3`…) quand le nom est déjà pris.
 */
export function recordingFileName(device: string, at: Date, suffix = ''): string {
  const name =
    device
      .replace(/[/\\:*?"<>|\p{Cc}]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || 'Simulator'
  const date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
  const time = `${pad(at.getHours())}.${pad(at.getMinutes())}.${pad(at.getSeconds())}`
  return `Bobine ${name} ${date} ${time}${suffix}.mp4`
}

/** Place libre du disque qui porte `dir` ; `undefined` si elle ne se lit pas. */
export async function freeBytes(dir: string): Promise<number | undefined> {
  try {
    const stats = await statfs(dir)
    return stats.bavail * stats.bsize
  } catch {
    return undefined
  }
}

/** Ce qu'un MP4 contient au premier niveau : de quoi dire s'il se lit. */
export interface Mp4Outline {
  /** En-tête du film (`moov`) présent et entier. */
  header: boolean
  /** Fragments entiers : une boîte `moof` suivie d'une boîte `mdat` entière. */
  fragments: number
  /** Toutes les boîtes sont entières (fichier fini, ou coupé net entre deux boîtes). */
  whole: boolean
  /** Durée annoncée par l'en-tête (`mvhd`), en ms ; 0 si elle n'y est pas (fichier interrompu). */
  headerMs: number
}

/** Durée de `mvhd` (version 0 ou 1) au début du contenu d'un `moov`, en ms ; 0 sinon. */
export function mvhdDurationMs(moov: Buffer): number {
  let offset = 0
  while (offset + 8 <= moov.length) {
    const length = moov.readUInt32BE(offset)
    const type = moov.toString('latin1', offset + 4, offset + 8)
    if (length < 8 || offset + length > moov.length) return 0
    if (type === 'mvhd') {
      const box = moov.subarray(offset + 8, offset + length)
      const version = box[0]
      if (version === 1 && box.length >= 32) {
        const scale = box.readUInt32BE(20)
        return scale > 0 ? Math.round((Number(box.readBigUInt64BE(24)) / scale) * 1000) : 0
      }
      if (version === 0 && box.length >= 20) {
        const scale = box.readUInt32BE(12)
        return scale > 0 ? Math.round((box.readUInt32BE(16) / scale) * 1000) : 0
      }
      return 0
    }
    offset += length
  }
  return 0
}

/**
 * Lit la structure d'un MP4 (boîtes du premier niveau, sans lire les images) : un fichier
 * fragmenté interrompu se lit jusqu'au dernier fragment entier.
 */
export async function mp4Outline(path: string): Promise<Mp4Outline> {
  const outline: Mp4Outline = { header: false, fragments: 0, whole: true, headerMs: 0 }
  const file = await open(path, 'r')
  try {
    const size = (await file.stat()).size
    const head = Buffer.alloc(16)
    let offset = 0
    let fragmentOpen = false
    while (offset < size) {
      const { bytesRead } = await file.read(head, 0, 16, offset)
      if (bytesRead < 8) {
        outline.whole = false
        break
      }
      let length = head.readUInt32BE(0)
      const type = head.toString('latin1', 4, 8)
      const headerSize = length === 1 ? 16 : 8
      if (length === 1) {
        if (bytesRead < 16) {
          outline.whole = false
          break
        }
        length = Number(head.readBigUInt64BE(8))
      } else if (length === 0) {
        length = size - offset
      }
      if (length < 8 || offset + length > size) {
        outline.whole = false
        break
      }
      if (type === 'moov') {
        outline.header = true
        // En-tête : quelques Ko ; au-delà de 16 Mo, on ne le lit pas (durée inconnue).
        if (length <= 16 * 1024 ** 2) {
          const content = Buffer.alloc(length - headerSize)
          await file.read(content, 0, content.length, offset + headerSize)
          outline.headerMs = mvhdDurationMs(content)
        }
      } else if (type === 'moof') fragmentOpen = true
      else if (type === 'mdat' && fragmentOpen) {
        outline.fragments++
        fragmentOpen = false
      }
      offset += length
    }
  } finally {
    await file.close()
  }
  return outline
}

/**
 * Le fichier se lit-il ? Il faut l'en-tête (`moov`) : un fichier fini (réécrit d'un bloc par
 * l'encodeur, entier) ou un fichier interrompu, lisible jusqu'à son dernier fragment entier.
 * Mesuré sur `AVAssetWriter` (2026-12-09) : interrompu, `ftyp`, `mdat` (première seconde), `moov`,
 * puis des paires `moof` + `mdat` ; fini, `ftyp`, `mdat`, `moov`.
 */
export const playable = (outline: Mp4Outline): boolean =>
  outline.header && (outline.whole || outline.fragments > 0)

/**
 * Durée d'un fichier : celle de l'en-tête (fichier fini), plus une seconde par fragment entier
 * (fichier interrompu, dont l'en-tête ne décrit que la première seconde ; approchée à la seconde).
 * Mesuré : interrompu à 5 s, en-tête 1 s + 3 fragments = 4 s lisibles (`ffprobe` : 4 s).
 */
export const outlineMs = (outline: Mp4Outline): number =>
  outline.headerMs + outline.fragments * 1000

/** Supprime un fichier d'enregistrement sans rien de lisible (jamais d'erreur). */
export async function discard(path: string): Promise<void> {
  await rm(path, { force: true }).catch(() => {})
}
