import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO, loadDemo } from './demo'
import { useSession } from '@/shared/store/session'
import { validateLayout } from '@/features/layout-check/utils/validate'
import { parseInstance } from '@/shared/lib/problemJson'

const pub = (p: string) => readFileSync(fileURLToPath(new URL('../../../public' + p, import.meta.url)), 'utf8')

describe('demo data', () => {
  beforeEach(() => {
    useSession.getState().clearInstance()
    vi.stubGlobal('fetch', async (url: string) => new Response(pub(url)))
  })

  it('ships layouts that pass the checker with the documented set counts', () => {
    const instance = parseInstance(pub(DEMO.instance))
    const counts = DEMO.layouts.map((l) => validateLayout(instance, JSON.parse(pub(l.file)).placements))
    expect(counts.map((r) => [r.valid, r.n])).toEqual([
      [true, 334],
      [true, 468],
    ])
  })

  it('loads the instance and both layouts, baseline left and optimised right', async () => {
    await loadDemo()
    const st = useSession.getState()
    expect(st.instanceName).toBe(DEMO.name)
    expect(st.layouts.map((l) => l.label).sort()).toEqual(['Demo · Cơ sở', 'Demo · Tối ưu'])
    const label = (id: string | null) => st.layouts.find((l) => l.id === id)?.label
    expect([label(st.compare[0]), label(st.compare[1])]).toEqual(['Demo · Cơ sở', 'Demo · Tối ưu'])
  })
})
