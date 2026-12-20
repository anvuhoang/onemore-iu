import { describe, expect, it } from 'vitest'
import { buildReportHtml } from './report'
import type { Layout } from '@/shared/types/layout'

const instance = { L: 6000, W: 1500, pieces: [] }
const base: Layout = {
  id: 'a',
  label: 'Dynamic <1>',
  source: 'job',
  runtimeS: 114.656,
  placements: [],
  createdAt: 0,
  check: {
    state: 'done',
    report: {
      valid: true,
      setsSubmitted: 13,
      n: 13,
      wa: 1234567,
      utilization: 0.767413,
      setArea: 1,
      pieceCount: 286,
      violations: [],
      flagged: [],
      durationMs: 1,
    },
  },
}

describe('buildReportHtml', () => {
  it('prints the checked numbers, hash and escapes labels', () => {
    const html = buildReportHtml({
      instance,
      instanceName: 'set_000292',
      layout: base,
      placementsSha256: 'abc123',
      generatedAt: new Date(0),
    })
    expect(html).toContain('set_000292')
    expect(html).toContain('Dynamic &lt;1&gt;')
    expect(html).toContain('76,74 %')
    expect(html).toContain('114,7 giây')
    expect(html).toContain('Hợp lệ theo checker trong web')
    expect(html).toContain('abc123')
    expect(html).toContain('không phải xác nhận của checker BTC')
  })

  it('reports violations and missing check honestly', () => {
    const bad: Layout = {
      ...base,
      check: {
        state: 'done',
        report: {
          ...(base.check as { state: 'done'; report: never }).report,
          valid: false,
          violations: [{ kind: 'gap', placements: [0, 1], setIds: [1], message: 'Khe 0,5 mm' }],
        },
      },
    }
    const html = buildReportHtml({ instance, instanceName: null, layout: bad, placementsSha256: 'x', generatedAt: new Date(0) })
    expect(html).toContain('Không hợp lệ: 1 vi phạm')
    expect(html).toContain('<li>Khe 0,5 mm</li>')
    const pending = buildReportHtml({
      instance,
      instanceName: null,
      layout: { ...base, check: { state: 'running' } },
      placementsSha256: 'x',
      generatedAt: new Date(0),
    })
    expect(pending).toContain('Chưa có kết quả kiểm tra')
  })
})
