import { useEffect, useState } from 'react'
import { parseInstance } from '@/shared/lib/problemJson'
import { useSession } from '@/shared/store/session'
import type { Placement } from '@/shared/types/problem'

/** Real solver output for the sample in the problem statement; see public/samples/demo/README.md. */
export const DEMO = {
  name: 'de-bai-vi-du.json (demo)',
  instance: '/samples/de-bai-vi-du.json',
  layouts: [
    { file: '/samples/demo/de-bai-vi-du.baseline.json', label: 'Demo · Cơ sở', mode: 'baseline' as const },
    { file: '/samples/demo/de-bai-vi-du.optimized.json', label: 'Demo · Tối ưu', mode: 'optimized' as const },
  ],
}

let loading: Promise<void> | null = null

/** Replace the session with the demo instance and its two layouts (checked by LayoutCheckRunner). */
export function loadDemo() {
  loading ??= (async () => {
    const text = await (await fetch(DEMO.instance)).text()
    const files = await Promise.all(
      DEMO.layouts.map(async (l) => ((await (await fetch(l.file)).json()) as { placements: Placement[] }).placements),
    )
    const st = useSession.getState()
    st.loadInstance(DEMO.name, parseInstance(text))
    DEMO.layouts.forEach((l, i) => st.addLayout({ label: l.label, source: 'file', mode: l.mode, placements: files[i] }))
    // Baseline on the left, optimised on the right.
    const [opt, base] = useSession.getState().layouts
    st.setCompare(0, base.id)
    st.setCompare(1, opt.id)
    st.setActive(opt.id)
  })().finally(() => {
    loading = null
  })
  return loading
}

/**
 * Pages that need layouts call this. With no layout at all in the session the demo loads by itself;
 * if the user already has work, nothing is replaced and the page offers a button instead.
 */
export function useDemoSession() {
  // Never replace a pattern set the user opened themselves, even before they solve it.
  const empty = useSession((st) => st.layouts.length === 0 && (!st.instance || st.instanceName === DEMO.name))
  const [error, setError] = useState('')
  useEffect(() => {
    if (empty) loadDemo().catch((e: Error) => setError(e.message))
  }, [empty])
  return { loading: empty && !error, error }
}

export const DEMO_NOTE =
  'Đang xem dữ liệu demo: đề ví dụ của BTC với hai sơ đồ do solver thật tạo sẵn (cơ sở 334 bộ, tối ưu 468 bộ). Mở bộ rập khác ở bàn giác để dùng dữ liệu của bạn.'
