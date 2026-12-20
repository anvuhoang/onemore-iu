import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { placementsFingerprint, submissionText } from './fingerprint'
import type { Placement } from '@/shared/types/problem'

const rows = [
  {
    set_id: 1,
    piece_id: 'R1',
    vertices: [
      [0, 0],
      [10, 0],
      [10, 5],
      [0, 5],
    ],
  },
] as unknown as Placement[]

describe('placementsFingerprint', () => {
  it('is the SHA-256 of the exact submission text', async () => {
    const expected = createHash('sha256').update(submissionText(rows), 'utf8').digest('hex')
    expect(await placementsFingerprint(rows)).toBe(expected)
  })

  it('changes when a coordinate changes', async () => {
    const moved = [{ ...rows[0], vertices: [[1, 0], ...(rows[0] as { vertices: number[][] }).vertices.slice(1)] }]
    expect(await placementsFingerprint(moved as unknown as Placement[])).not.toBe(await placementsFingerprint(rows))
  })
})
