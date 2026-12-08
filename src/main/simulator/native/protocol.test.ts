import { describe, expect, it } from 'vitest'
import { parseHelperLine } from './protocol'

describe('protocole de l’aide native', () => {
  it('lit hello, fatal, images et réponses', () => {
    expect(
      parseHelperLine(
        '{"type":"hello","protocol":1,"helper":"0.1.0","coreSimulator":"1174.21","hid":"dtuhid","frames":true,"screen":{"width":402,"height":874,"scale":3}}'
      )
    ).toMatchObject({ type: 'hello', protocol: 1 })
    expect(parseHelperLine('{"type":"fatal","code":"not-booted","message":"m"}')).toMatchObject({
      code: 'not-booted'
    })
    expect(parseHelperLine('{"type":"frame","stream":1,"seq":2,"jpeg":"QQ=="}')).toMatchObject({
      stream: 1
    })
    expect(parseHelperLine('{"id":3,"ok":true,"settled":false,"settleMs":100}')).toMatchObject({
      id: 3,
      settled: false
    })
    expect(
      parseHelperLine(
        '{"id":null,"ok":false,"error":{"code":"bad-request","message":"not a JSON object"}}'
      )
    ).toMatchObject({ ok: false })
  })

  it('refuse ce qui n’a pas la forme du protocole', () => {
    for (const line of [
      'pas du JSON',
      '[1,2]',
      '{"type":"hello","protocol":"1"}',
      '{"type":"autre"}',
      '{"id":"3","ok":true}',
      '{"id":3,"ok":false,"error":"boom"}',
      '{"type":"frame","stream":1}'
    ])
      expect(parseHelperLine(line), line).toBeUndefined()
  })
})
