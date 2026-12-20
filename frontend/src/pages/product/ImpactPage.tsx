import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '@/shared/store/session'
import { DemoEmpty } from '@/shared/demo/DemoParts'
import { useDemoSession } from '@/shared/demo/demo'
import s from './Product.module.css'
const fmt = (n: number) => n.toLocaleString('vi-VN')
export function ImpactPage() {
  const demo = useDemoSession()
  const layouts = useSession((st) => st.layouts).filter((l) => l.check.state === 'done' && l.check.report.valid)
  const [daily, setDaily] = useState(100),
    [days, setDays] = useState(26),
    [price, setPrice] = useState(200000),
    [order, setOrder] = useState(10000),
    [beforeId, setBefore] = useState(''),
    [afterId, setAfter] = useState('')
  const a = layouts.find((l) => l.id === beforeId) ?? layouts[1],
    b = layouts.find((l) => l.id === afterId) ?? layouts[0]
  if (!a || !b || a.check.state !== 'done' || b.check.state !== 'done')
    return (
      <div className={s.page}>
        <h1>ONE MORE Impact</h1>
        <DemoEmpty loading={demo.loading} hint="Cần hai sơ đồ hợp lệ của cùng bộ rập." />
        <Link to="/">Về bàn giác</Link>
      </div>
    )
  const na = a.check.report.n,
    nb = b.check.report.n,
    sheets = daily * days,
    sa = na ? Math.ceil(order / na) : null,
    sb = nb ? Math.ceil(order / nb) : null
  return (
    <div className={s.page}>
      <h1>ONE MORE Impact</h1>
      <p>Mô phỏng sản lượng và chi phí vật liệu từ hai sơ đồ đã kiểm tra.</p>
      <div className={s.grid}>
        <section className={s.card}>
          <h2>Thông số sản xuất</h2>
          <div className={s.fields}>
            <label>
              Hiện tại
              <select value={a.id} onChange={(e) => setBefore(e.target.value)}>
                {layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} ({l.check.state === 'done' ? l.check.report.n : '…'} bộ)
                  </option>
                ))}
              </select>
            </label>
            <label>
              Thay thế
              <select value={b.id} onChange={(e) => setAfter(e.target.value)}>
                {layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} ({l.check.state === 'done' ? l.check.report.n : '…'} bộ)
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                ['Tấm mỗi ngày', daily, setDaily],
                ['Ngày sản xuất', days, setDays],
                ['Giá mỗi tấm (VNĐ)', price, setPrice],
                ['Nhu cầu (bộ)', order, setOrder],
              ] as const
            ).map(([label, val, set]) => (
              <label key={label}>
                {label}
                <input
                  type="number"
                  min="0"
                  value={val}
                  onChange={(e) => set(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                />
              </label>
            ))}
          </div>
        </section>
        <section className={s.card}>
          <h2>Cùng lượng vải · {fmt(sheets)} tấm</h2>
          <div className={s.stats}>
            <div className={s.stat}>
              Hiện tại<strong>{fmt(na * sheets)} bộ</strong>
            </div>
            <div className={s.stat}>
              Thay thế<strong>{fmt(nb * sheets)} bộ</strong>
            </div>
            <div className={s.stat}>
              Chênh lệch<strong>{fmt((nb - na) * sheets)} bộ</strong>
            </div>
          </div>
          <h2>Cùng đơn hàng</h2>
          {sa !== null && sb !== null ? (
            <div className={s.stats}>
              <div className={s.stat}>
                Tấm hiện tại / thay thế
                <strong>
                  {fmt(sa)} / {fmt(sb)}
                </strong>
              </div>
              <div className={s.stat}>
                Chênh lệch chi phí vải<strong>{fmt((sa - sb) * price)} ₫</strong>
              </div>
            </div>
          ) : (
            <p>Không thể hoàn thành đơn hàng khi số bộ/tấm bằng 0.</p>
          )}
          <p className={s.note}>Ước tính từ giả định nhập vào. Chưa gồm chi phí may và vận hành.</p>
        </section>
      </div>
    </div>
  )
}
