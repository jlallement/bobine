/**
 * Schémas XSD livrés avec les skills docx, pptx et xlsx (fiche 296, R12, décision du 2026-11-29) :
 * schémas Ecma (ECMA-376 5e édition, Parties 2 et 4) intacts octet pour octet, points d'entrée
 * écrits pour Bobine, et chargement réel des schémas que nomment les validateurs du skill.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..', '..')
const vendor = join(root, 'vendor', 'office-skills')
const manifest = JSON.parse(readFileSync(join(root, 'vendor', 'office-schemas.json'), 'utf8')) as {
  skills: string[]
  ecma: {
    sources: { standard: string; inner: string; innerSha256: string; into: string }[]
    files: Record<string, string>
  }
  bobine: Record<string, string>
}
const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')
const schemasOf = (skill: string) => join(vendor, skill, 'scripts', 'office', 'schemas')
const ISO = 'ISO-IEC29500-4_2016'

/**
 * Empreintes SHA-256 des fichiers des archives officielles d'Ecma (`OfficeOpenXML-XMLSchema-
 * Transitional.zip`, Partie 4, décembre 2016 ; `OpenPackagingConventions-XMLSchema.zip`, Partie 2,
 * décembre 2021), relevées à leur extraction. Écrites ici en plus du manifeste : une retouche d'un
 * fichier Ecma (même une fin de ligne) rougit, manifeste refait ou non.
 */
const OFFICIAL: Record<string, string> = {
  'ecma/fouth-edition/opc-contentTypes.xsd':
    '49ec1c03440a9b5590e69acdf92b200fe133697de0b05f43a129fb94d1885026',
  'ecma/fouth-edition/opc-coreProperties.xsd':
    '69688ea15f82a870053b9a60c79359063dbcfeec9cdabafabad51a53934bc35b',
  'ecma/fouth-edition/opc-digSig.xsd':
    'ee7e7e1b9a1340536e25e87c8650a2b90a43b0e67d02d6746cd430048b3c1439',
  'ecma/fouth-edition/opc-relationships.xsd':
    '607ffb6879cf5d5d765bfdfb2548f3f427ea964ddee6d08a15f0dc781749866d',
  'ecma/transitional/dml-chart.xsd':
    '4de4390a26e7e44e682ed98b39872cce2620f807f5b0de421567a43f74526388',
  'ecma/transitional/dml-chartDrawing.xsd':
    '3fd0586f2637b98bb9886f0e0b67d89e1cc987c2d158cc7deb5f5b9890ced412',
  'ecma/transitional/dml-diagram.xsd':
    '809f77f658f71e10f5cfbf99e25c895a23a4e62c81210b59a2fe8c7fb24849d2',
  'ecma/transitional/dml-lockedCanvas.xsd':
    '5cb76dabd8b97d1e9308a1700b90c20139be4d50792d21a7f09789f5cccd6026',
  'ecma/transitional/dml-main.xsd':
    '6978ba7e889070b0c3cb5b546b23e5a6c3516134afc53b87a21f482ca33f3858',
  'ecma/transitional/dml-picture.xsd':
    '5d389d42befbebd91945d620242347caecd3367f9a3a7cf8d97949507ae1f53c',
  'ecma/transitional/dml-spreadsheetDrawing.xsd':
    'b4532b6d258832953fbb3ee4c711f4fe25d3faf46a10644b2505f17010d01e88',
  'ecma/transitional/dml-wordprocessingDrawing.xsd':
    '2dbfd4719505bf39b568005994a433997cbeac59cebc9d4867d564c94e9ba03a',
  'ecma/transitional/pml.xsd': '39c6396b7b1f096885c3ceba5dab30e3ee14291c45a1d6fa6038ec4db69d88d0',
  'ecma/transitional/shared-additionalCharacteristics.xsd':
    '3c6709101c6aaa82888df5d8795c33f9e857196790eb320d9194e64be2b6bdd8',
  'ecma/transitional/shared-bibliography.xsd':
    '0b364451dc36a48dd6dae0f3b6ada05fd9b71e5208211f8ee5537d7e51a587e2',
  'ecma/transitional/shared-commonSimpleTypes.xsd':
    '48675c4f82f6b097434d4b7e313635b790257cca58fa90dd0e8f19c9affa18ed',
  'ecma/transitional/shared-customXmlDataProperties.xsd':
    '0ef4bb354ff44b923564c4ddbdda5987919d220225129ec94614a618ceafc281',
  'ecma/transitional/shared-customXmlSchemaProperties.xsd':
    '0d103b99a4a8652f8871552a69d42d2a3760ac6a5e3ef02d979c4273257ff6a4',
  'ecma/transitional/shared-documentPropertiesCustom.xsd':
    '9c085407751b9061c1f996f6c39ce58451be22a8d334f09175f0e89e42736285',
  'ecma/transitional/shared-documentPropertiesExtended.xsd':
    'bc92e36ccd233722d4c5869bec71ddc7b12e2df56059942cce5a39065cc9c368',
  'ecma/transitional/shared-documentPropertiesVariantTypes.xsd':
    '7b5b7413e2c895b1e148e82e292a117d53c7ec65b0696c992edca57b61b4a74b',
  'ecma/transitional/shared-math.xsd':
    '132e44dc10f2959e3f585584e5d82e7b2e329691e3010646e497710bd9774152',
  'ecma/transitional/shared-relationshipReference.xsd':
    '12264f3c03d738311cd9237d212f1c07479e70f0cbe1ae725d29b36539aef637',
  'ecma/transitional/sml.xsd': '495debc8fa967b77ed37799747b049832f2c95b2ecdb9f19ddcd68f8c9f96ab9',
  'ecma/transitional/vml-main.xsd':
    '335e9ecd40bb594ec4b916ac8c7b9eead4e16fe1b79f9d4105fdb1c43b66bb1c',
  'ecma/transitional/vml-officeDrawing.xsd':
    '585bedc1313b40888dcc544cb74cd939a105ee674f3b1d3aa1cc6d34f70ff155',
  'ecma/transitional/vml-presentationDrawing.xsd':
    '133c9f64a5c5d573b78d0a474122b22506d8eadb5e063f67cdbbb8fa2f161d0e',
  'ecma/transitional/vml-spreadsheetDrawing.xsd':
    '6bdeb169c3717eb01108853bd9fc5a3750fb1fa5b82abbdd854d49855a40f519',
  'ecma/transitional/vml-wordprocessingDrawing.xsd':
    '475dcae1e7d1ea46232db6f8481040c15e53a52a3c256831d3df204212b0e831',
  'ecma/transitional/wml.xsd': '0f7784b36ddc42950e5ff354cd608b83b60e4de39325d5568913f1225365029b'
}

/** Points d'entrée de Bobine : ceux que nomment les validateurs, et `shared-commonSimpleTypes`. */
const ENTRY_POINTS = [
  'dml-chart',
  'dml-main',
  'pml',
  'shared-commonSimpleTypes',
  'shared-documentPropertiesCustom',
  'shared-documentPropertiesExtended',
  'sml',
  'wml'
]

describe('schémas Ecma livrés (fiche 296, R12)', () => {
  it('les 26 de la Partie 4 et les 4 de la Partie 2, et le manifeste les décrit tels quels', () => {
    expect(Object.keys(manifest.ecma.files).sort()).toEqual(Object.keys(OFFICIAL).sort())
    expect(manifest.ecma.files).toEqual(OFFICIAL)
    const names = Object.keys(OFFICIAL)
    expect(names.filter((n) => n.startsWith('ecma/transitional/'))).toHaveLength(26)
    expect(names.filter((n) => n.startsWith('ecma/fouth-edition/'))).toHaveLength(4)
    expect(manifest.ecma.sources.map((s) => [s.inner, s.innerSha256, s.into])).toEqual([
      [
        'OfficeOpenXML-XMLSchema-Transitional.zip',
        'd34187520749998af306faf1b730e568b0ca6d88ad24638a407c0a9bb4ca04fc',
        'ecma/transitional/'
      ],
      [
        'OpenPackagingConventions-XMLSchema.zip',
        'e5a0a7c1f43ac8b8f66d850f48545c2ead09f6d632bb8539fab79962c7fd55df',
        'ecma/fouth-edition/'
      ]
    ])
  })

  it.each(['docx', 'pptx', 'xlsx'])(
    '%s : chaque fichier Ecma a l’empreinte officielle (fins de ligne CRLF comprises), rien de plus',
    (skill) => {
      expect(manifest.skills).toContain(skill)
      const ecma = join(schemasOf(skill), 'ecma')
      const present = readdirSync(ecma).flatMap((dir) =>
        readdirSync(join(ecma, dir)).map((name) => `ecma/${dir}/${name}`)
      )
      expect(present.sort()).toEqual(Object.keys(OFFICIAL).sort())
      for (const [name, hash] of Object.entries(OFFICIAL)) {
        expect([name, sha256(join(schemasOf(skill), name))]).toEqual([name, hash])
      }
    }
  )

  it('pdf n’en reçoit pas (ses scripts ne valident rien)', () => {
    expect(manifest.skills).toEqual(['docx', 'pptx', 'xlsx'])
    expect(existsSync(join(vendor, 'pdf', 'scripts', 'office'))).toBe(false)
  })
})

describe('points d’entrée écrits pour Bobine (fiche 296, R12)', () => {
  it.each(['docx', 'pptx', 'xlsx'])(
    '%s : les huit, chacun charge `xml.xsd` puis inclut le schéma Ecma de même nom, sans autre définition',
    (skill) => {
      expect(Object.keys(manifest.bobine).sort()).toEqual(
        ENTRY_POINTS.map((n) => `${ISO}/${n}.xsd`)
      )
      const iso = join(schemasOf(skill), ISO)
      expect(readdirSync(iso).sort()).toEqual(
        [...ENTRY_POINTS.map((n) => `${n}.xsd`), 'xml.xsd'].sort()
      )
      for (const name of ENTRY_POINTS) {
        const path = join(iso, `${name}.xsd`)
        expect(sha256(path)).toBe(manifest.bobine[`${ISO}/${name}.xsd`])
        const text = readFileSync(path, 'utf8')
        const ecma = readFileSync(join(schemasOf(skill), 'ecma', 'transitional', `${name}.xsd`))
          .toString('utf8')
          .replace(/^﻿/, '')
        const namespace = /targetNamespace="([^"]+)"/.exec(ecma)?.[1]
        expect(text).toContain(`targetNamespace="${namespace}"`)
        expect(text).toContain('Entry point written for Bobine')
        // Hors commentaire : seulement l'import de xml.xsd et l'inclusion du schéma Ecma.
        const body = text.replace(/<!--[\s\S]*?-->/g, '')
        expect(body.match(/<xsd:[a-z]+/g)).toEqual(['<xsd:schema', '<xsd:import', '<xsd:include'])
        expect(body).toContain(
          '<xsd:import namespace="http://www.w3.org/XML/1998/namespace" schemaLocation="xml.xsd"/>'
        )
        expect(body).toContain(`<xsd:include schemaLocation="../ecma/transitional/${name}.xsd"/>`)
      }
    }
  )
})

/**
 * Chargement réel par lxml (comme `validators/base.py`), sans réseau. Python avec lxml :
 * `BOBINE_XSD_PYTHON`, sinon aucun (les Pythons des machines d'essai n'ont pas lxml) : sauté, dit.
 */
const xsdPython = process.env['BOBINE_XSD_PYTHON']
const hasLxml =
  !!xsdPython &&
  (() => {
    try {
      execFileSync(xsdPython, ['-I', '-c', 'import lxml.etree'], { stdio: 'ignore' })
      return true
    } catch {
      return false
    }
  })()

/** Programme : charge chaque schéma donné comme `_load_schema` du skill, dit OK ou l'erreur. */
const LOAD = `
import sys, lxml.etree as E
for p in sys.argv[1:]:
    try:
        with open(p, 'rb') as f:
            E.XMLSchema(E.parse(f, parser=E.XMLParser(), base_url=p))
        print('OK')
    except Exception as e:
        print('ERR ' + str(e).replace('\\n', ' '))
`

describe.skipIf(!hasLxml)(
  'schémas nommés par les validateurs, chargés par lxml (fiche 296)',
  () => {
    it.each(['docx', 'pptx', 'xlsx'])(
      '%s : les 13 de SCHEMA_MAPPINGS se chargent ; opc-coreProperties seul a besoin de Dublin Core en ligne, erreur que le validateur ignore',
      (skill) => {
        const base = readFileSync(
          join(vendor, skill, 'scripts', 'office', 'validators', 'base.py'),
          'utf8'
        )
        const block = /SCHEMA_MAPPINGS = \{([\s\S]*?)\}/.exec(base)?.[1] ?? ''
        const mapped = [...new Set([...block.matchAll(/:\s*"([^"]+\.xsd)"/g)].map((m) => m[1]))]
        expect(mapped).toHaveLength(13)
        // Le validateur passe les erreurs qui citent Dublin Core (`IGNORED_VALIDATION_ERRORS`).
        expect(base).toContain('"purl.org/dc/terms",')
        const paths = mapped.map((m) => join(schemasOf(skill), m ?? ''))
        const out = execFileSync(xsdPython ?? '', ['-I', '-c', LOAD, ...paths], {
          encoding: 'utf8'
        })
          .trim()
          .split('\n')
        const results = Object.fromEntries(mapped.map((m, i) => [m, out[i]]))
        for (const [name, result] of Object.entries(results)) {
          if (name === 'ecma/fouth-edition/opc-coreProperties.xsd') {
            expect(result).toMatch(/^ERR .*purl\.org\/dc\/terms/)
          } else expect([name, result]).toEqual([name, 'OK'])
        }
      }
    )
  }
)
