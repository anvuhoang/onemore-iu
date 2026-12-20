import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession, useActiveLayout } from '@/shared/store/session'
import { MarkerCanvas } from '@/features/layout-viewer'
import { createWorkerClient } from '@/shared/lib/worker/createWorkerClient'
import { ACCESSORY_TEMPLATES } from '@/features/offcut-reuse/utils/offcut'
import { downloadText } from '@/shared/lib/file'
import type { ProRequest, ProResult } from './pro.worker'
import { DemoEmpty } from '@/shared/demo/DemoParts'
import { useDemoSession } from '@/shared/demo/demo'
import s from './Product.module.css'
const call = createWorkerClient<ProRequest>(() => new Worker(new URL('./pro.worker.ts', import.meta.url), { type: 'module' }))
export function LifeProPage() {
  const demo = useDemoSession()
  const instance = useSession((st) => st.instance),
    layout = useActiveLayout()
  const [objective, setObjective] = useState<'area' | 'products' | 'value'>('area'),
    [busy, setBusy] = useState(false),
    [prices, setPrices] = useState([10000, 25000, 40000]),
    [result, setResult] = useState<{ key: string; data: ProResult } | null>(null),
    [error, setError] = useState('')
  const key = layout?.id + ':' + objective + ':' + prices.join(','),
    data = result?.key === key ? result.data : null
  if (!instance || !layout)
    return (
      <div className={s.page}>
        <h1>ONE MORE LIFE Pro</h1>
        <DemoEmpty loading={demo.loading} hint="Cần sơ đồ chính hợp lệ." />
        <Link to="/">Về bàn giác</Link>
      </div>
    )
  const valid = layout.check.state === 'done' && layout.check.report.valid
  async function run() {
    if (!instance || !layout || !valid) return
    setBusy(true)
    setError('')
    try {
      setResult({ key, data: await call<ProResult>({ instance, placements: layout.placements, objective, prices }) })
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={s.page}>
      <h1>ONE MORE LIFE Pro</h1>
      <p>Thử sáu thứ tự phối hợp mẫu phụ kiện, giữ nguyên sơ đồ chính.</p>
      <div className={s.actions}>
        <label>
          Mục tiêu
          <select value={objective} onChange={(e) => setObjective(e.target.value as 'area' | 'products' | 'value')}>
            <option value="area">Diện tích tận dụng</option>
            <option value="products">Số phụ kiện hoàn chỉnh</option>
            <option value="value">Giá trị ước tính</option>
          </select>
        </label>
        <button disabled={!valid || busy} onClick={run}>
          {busy ? 'Đang thử tổ hợp…' : 'Tìm tổ hợp phụ kiện'}
        </button>
      </div>
      {objective === 'value' && (
        <div className={s.actions}>
          {ACCESSORY_TEMPLATES.map((t, i) => (
            <label key={t.id}>
              Giá {t.name} (VNĐ)
              <input
                type="number"
                min="0"
                max="1000000000"
                value={prices[i]}
                onChange={(e) =>
                  setPrices(prices.map((v, j) => (i === j ? Math.max(0, Math.min(1000000000, Number(e.target.value) || 0)) : v)))
                }
              />
            </label>
          ))}
        </div>
      )}
      {!valid && <p>Sơ đồ cần qua kiểm tra nội bộ.</p>}
      {error && <p role="alert">{error}</p>}
      <MarkerCanvas instance={instance} placements={layout.placements} overlay={data?.pieces} muted={!!data} height="400px" />
      {data && (
        <section className={s.card}>
          <h2>Phương án tốt nhất đã thử</h2>
          <div className={s.stats}>
            {Object.entries(data.counts).map(([name, count]) => (
              <div className={s.stat} key={name}>
                {name}
                <strong>{count}</strong>
              </div>
            ))}
            <div className={s.stat}>
              Diện tích thêm<strong>{data.area.toLocaleString('vi-VN')} mm²</strong>
            </div>
          </div>
          {objective === 'value' && (
            <p>Giá trị ước tính: {data.value.toLocaleString('vi-VN')} ₫. Giá do người dùng nhập, chưa trừ chi phí.</p>
          )}
          <button
            onClick={() =>
              downloadText(
                'life-pro.json',
                JSON.stringify(
                  { ...data, objective, prices: Object.fromEntries(ACCESSORY_TEMPLATES.map((t, i) => [t.id, prices[i]])) },
                  null,
                  2,
                ),
              )
            }
          >
            Tải rập phụ kiện
          </button>
          <p className={s.note}>Rập phụ kiện tách khỏi JSON thi. Kết quả heuristic, cần xác nhận vật liệu và khả năng may.</p>
        </section>
      )}
    </div>
  )
}
