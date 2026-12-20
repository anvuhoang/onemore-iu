import { useState, type ReactNode } from 'react'
import { useSession } from '@/shared/store/session'
import { DEMO, DEMO_NOTE, loadDemo } from './demo'

export function DemoButton() {
  const [error, setError] = useState('')
  return (
    <>
      <button type="button" onClick={() => loadDemo().catch((e: Error) => setError(e.message))}>
        Nạp dữ liệu demo (thay phiên hiện tại)
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  )
}

/** Empty-state body: a loading line while the demo loads or is being checked, else the page's own hint and a button. */
export function DemoEmpty({ hint, loading }: { hint: ReactNode; loading: boolean }) {
  const checking = useSession((st) => st.layouts.some((l) => l.check.state === 'running'))
  if (loading || checking) return <p role="status">Đang nạp và kiểm tra dữ liệu demo…</p>
  return (
    <>
      <p>{hint}</p>
      <DemoButton />
    </>
  )
}

export function DemoBanner() {
  const isDemo = useSession((st) => st.instanceName === DEMO.name)
  return isDemo ? (
    <p
      role="note"
      style={{
        margin: '12px 24px 0',
        padding: '8px 12px',
        borderRadius: 8,
        background: '#fff4d6',
        color: '#5a4300',
        fontSize: 13,
      }}
    >
      {DEMO_NOTE}
    </p>
  ) : null
}
