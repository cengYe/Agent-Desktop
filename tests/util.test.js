import { describe, expect, test } from 'bun:test'
import { pumpLines } from '../server/util.ts'

describe('pumpLines', () => {
  test('keeps reading remaining lines when one line handler throws', async () => {
    const lines = []
    const errors = []
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('one\ntwo\nthree\n'))
        controller.close()
      },
    })
    await pumpLines(
      stream,
      (line) => {
        if (line === 'two') throw new Error('boom')
        lines.push(line)
      },
      (error) => errors.push(error instanceof Error ? error.message : String(error)),
    )
    expect(lines).toEqual(['one', 'three'])
    expect(errors).toEqual(['boom'])
  })
})
