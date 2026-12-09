/**
 * MP4 de synthèse pour les essais de l'enregistrement (fiche 342) : la structure de premier niveau
 * que laisse `AVAssetWriter` (mesurée le 2026-12-09), sans vraie image.
 * - fini : `ftyp`, `mdat`, `moov` (durée dans `mvhd`) ;
 * - interrompu : `ftyp`, `mdat` (première seconde), `moov` (1 s), puis des `moof` + `mdat` ;
 * - `cut` : la dernière boîte est coupée en son milieu (écriture arrêtée net).
 */
const box = (type: string, content: Buffer): Buffer => {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(8 + content.length, 0)
  head.write(type, 4, 'latin1')
  return Buffer.concat([head, content])
}

/** `mvhd` version 0 : échelle 600, durée en ms. */
export function mvhd(durationMs: number, version: 0 | 1 = 0): Buffer {
  if (version === 1) {
    const body = Buffer.alloc(32)
    body[0] = 1
    body.writeUInt32BE(600, 20)
    body.writeBigUInt64BE(BigInt(Math.round((durationMs / 1000) * 600)), 24)
    return box('mvhd', body)
  }
  const body = Buffer.alloc(20)
  body.writeUInt32BE(600, 12)
  body.writeUInt32BE(Math.round((durationMs / 1000) * 600), 16)
  return box('mvhd', body)
}

export function fakeMp4(
  shape: { finishedMs: number } | { fragments: number; cut?: boolean } | 'empty' | 'no-header'
): Buffer {
  const ftyp = box('ftyp', Buffer.from('mp42\0\0\0\0mp42isom', 'latin1'))
  const data = box('mdat', Buffer.alloc(64, 7))
  if (shape === 'empty') return Buffer.alloc(0)
  if (shape === 'no-header') return Buffer.concat([ftyp, data])
  if ('finishedMs' in shape) return Buffer.concat([ftyp, data, box('moov', mvhd(shape.finishedMs))])
  const parts = [ftyp, data, box('moov', mvhd(1000))]
  for (let i = 0; i < shape.fragments; i++) parts.push(box('moof', Buffer.alloc(16)), data)
  const file = Buffer.concat(parts)
  return shape.cut
    ? Buffer.concat([file, box('moof', Buffer.alloc(16)), data.subarray(0, 20)])
    : file
}
