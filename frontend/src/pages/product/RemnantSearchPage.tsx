import { useState } from 'react'
import { Link } from 'react-router-dom'
import { request } from '@/shared/api/client'
import { parseInstance } from '@/shared/lib/problemJson'
import { downloadText } from '@/shared/lib/file'
import { ACCESSORY_TEMPLATES } from '@/features/offcut-reuse/utils/offcut'
import { MarkerCanvas } from '@/features/layout-viewer'
import type { Instance, Placement } from '@/shared/types/problem'
import s from './Product.module.css'

type Remnant = { id: string; name: string; material: string; color: string; location: string; length: number; width: number }
type Match = { remnant: Remnant; products: number; placements: Placement[] }
type Plan = {
  allocations: { remnant_id: string; products: number }[]
  products: number
  shortfall: number
  area: number
}
type Response = { results: Match[]; searched: number; requested: number; plan: Plan }
function makePattern(index: number): Instance {
  const template = ACCESSORY_TEMPLATES[index]
  return {
    L: 6000,
    W: 1500,
    pieces: template.pieces.map((p) => ({
      id: p.id,
      quantity: p.quantity,
      vertices: [
        [0, 0],
        [p.w, 0],
        [p.w, p.h],
        [0, p.h],
      ],
    })),
  }
}
export function RemnantSearchPage() {
  const [pattern, setPattern] = useState<Instance>(makePattern(0))
  const [patternName, setPatternName] = useState(ACCESSORY_TEMPLATES[0].name)
  const [template, setTemplate] = useState('0')
  const [material, setMaterial] = useState(''),
    [color, setColor] = useState(''),
    [demand, setDemand] = useState(1)
  const [result, setResult] = useState<{ data: Response; pattern: Instance } | null>(null)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [expanded, setExpanded] = useState(''),
    [reserved, setReserved] = useState('')
  function choose(value: string) {
    setTemplate(value)
    setResult(null)
    setError('')
    if (value === 'file') setPatternName('')
    if (value !== 'file') {
      const i = Number(value)
      setPattern(makePattern(i))
      setPatternName(ACCESSORY_TEMPLATES[i].name)
    }
  }
  async function openFile(file: File | undefined) {
    if (!file) return
    try {
      const parsed = parseInstance(await file.text())
      setPattern(parsed)
      setPatternName(file.name)
      setResult(null)
      setError('')
    } catch (e) {
      setPatternName('')
      setResult(null)
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  async function search() {
    if (!patternName) return
    setBusy(true)
    setError('')
    setResult(null)
    setExpanded('')
    setReserved('')
    try {
      const data = await request<Response>('/remnants/search', {
        method: 'POST',
        body: JSON.stringify({ instance: pattern, requested: demand, material, color }),
      })
      setResult({ data, pattern })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  function planRemnants(data: Response) {
    return data.plan.allocations.map((a) => {
      const m = data.results.find((x) => x.remnant.id === a.remnant_id)!
      return { remnant: m.remnant, products: a.products, placements: m.placements.filter((p) => p.set_id <= a.products) }
    })
  }
  async function reservePlan(data: Response, pattern: Instance) {
    setBusy(true)
    setError('')
    try {
      // One request: the server reserves every remnant or none, and re-checks each layout.
      const allocations = planRemnants(data).map((r) => ({
        remnant_id: r.remnant.id,
        products: r.products,
        placements: r.placements,
      }))
      await request('/remnants/reserve', { method: 'POST', body: JSON.stringify({ instance: pattern, allocations }) })
      setReserved(
        'Đã giữ chỗ ' + allocations.length + ' mảnh và lưu sơ đồ cắt đã kiểm tra. Lần tìm sau sẽ không tính lại các mảnh này.',
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  function planJson(data: Response, pattern: Instance) {
    return JSON.stringify({ pattern, requested: data.requested, plan: data.plan, remnants: planRemnants(data) }, null, 2)
  }
  return (
    <div className={s.page}>
      <h1>Tìm vải dư theo rập</h1>
      <p>Chọn rập và số lượng cần làm, sau đó thử xếp trên các mảnh còn trong kho.</p>
      <div className={s.grid}>
        <section className={s.card}>
          <h2>Nhu cầu</h2>
          <div className={s.fields}>
            <label>
              Rập sản phẩm
              <select value={template} onChange={(e) => choose(e.target.value)}>
                {ACCESSORY_TEMPLATES.map((t, i) => (
                  <option key={t.id} value={i}>
                    {t.name}
                  </option>
                ))}
                <option value="file">Tải rập JSON</option>
              </select>
            </label>
            {template === 'file' && (
              <label>
                File rập JSON
                <input type="file" accept=".json,application/json" onChange={(e) => void openFile(e.target.files?.[0])} />
              </label>
            )}
            <p>
              Đang chọn: {patternName || 'Chưa có rập hợp lệ'} · {pattern.pieces.length} loại
            </p>
            <label>
              Số sản phẩm cần làm
              <input
                type="number"
                min="1"
                max="500"
                value={demand}
                onChange={(e) => setDemand(Math.max(1, Math.min(500, Math.floor(Number(e.target.value) || 1))))}
              />
            </label>
            <label>
              Chất liệu
              <input value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Ví dụ: Denim" />
            </label>
            <label>
              Màu
              <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="Ví dụ: Xanh" />
            </label>
            <button disabled={busy || !patternName} onClick={search}>
              {busy ? 'Đang kiểm tra…' : 'Tìm trong kho'}
            </button>
          </div>
          <p className={s.note}>Để trống chất liệu hoặc màu để tìm mọi giá trị. Chỉ xét mảnh còn kho.</p>
          <Link to="/kho-vai">Quản lý kho vải</Link>
        </section>
        <section className={s.card}>
          <h2>Kết quả</h2>
          {error && <p role="alert">{error}</p>}
          {result && (
            <>
              <p>
                Đã kiểm tra {result.data.searched} mảnh · nhu cầu {result.data.requested} sản phẩm.
              </p>
              {!result.data.searched && (
                <p>Không có mảnh nào còn kho khớp điều kiện. Kiểm tra bộ lọc hoặc các mảnh đang giữ chỗ.</p>
              )}
              {result.data.searched > 0 && !result.data.results.length && (
                <p>Chưa tìm được mảnh phù hợp với cấu hình xếp đã thử.</p>
              )}
              {result.data.plan.allocations.length > 0 && (
                <article className={s.card} aria-label="Kế hoạch phối hợp">
                  <h3>Kế hoạch phối hợp</h3>
                  <p>
                    <strong>
                      {result.data.plan.products}/{result.data.requested} sản phẩm
                    </strong>{' '}
                    từ {result.data.plan.allocations.length} mảnh, mỗi mảnh dùng một lần, tổng{' '}
                    {result.data.plan.area.toLocaleString('vi-VN')} mm² vải.
                    {result.data.plan.shortfall > 0 && ' Còn thiếu ' + result.data.plan.shortfall + ' sản phẩm.'}
                  </p>
                  <ul>
                    {result.data.plan.allocations.map((a) => {
                      const r = result.data.results.find((m) => m.remnant.id === a.remnant_id)?.remnant
                      return (
                        <li key={a.remnant_id}>
                          {r ? r.name + ' · ' + r.length + ' × ' + r.width + ' mm' : a.remnant_id}: {a.products} sản phẩm
                        </li>
                      )
                    })}
                  </ul>
                  <div className={s.actions}>
                    <button disabled={busy || !!reserved} onClick={() => void reservePlan(result.data, result.pattern)}>
                      Giữ chỗ các mảnh trong kế hoạch
                    </button>
                    <button onClick={() => downloadText('remnant-plan.json', planJson(result.data, result.pattern))}>
                      Tải kế hoạch
                    </button>
                  </div>
                  {reserved && <p role="status">{reserved}</p>}
                </article>
              )}
              {result.data.results.map(({ remnant: r, products, placements }) => (
                <article key={r.id} className={s.card}>
                  <h3>{r.name}</h3>
                  <p>
                    {r.material} · {r.color || 'Chưa ghi màu'} · {r.location || 'Chưa ghi vị trí'} · {r.length} × {r.width} mm
                  </p>
                  <p>
                    <strong>{products} sản phẩm hoàn chỉnh</strong>{' '}
                    {products >= result.data.requested ? '· Đủ nhu cầu' : '· Chưa đủ nhu cầu'}
                  </p>
                  <div className={s.actions}>
                    <button onClick={() => setExpanded(expanded === r.id ? '' : r.id)}>
                      {expanded === r.id ? 'Ẩn sơ đồ' : 'Xem sơ đồ'}
                    </button>
                    <button
                      onClick={() =>
                        downloadText(
                          'remnant-' + r.id + '.json',
                          JSON.stringify({ remnant: r, pattern: result.pattern, products, placements }, null, 2),
                        )
                      }
                    >
                      Tải phương án
                    </button>
                    <Link to={'/kho-vai?id=' + r.id}>Mở hồ sơ QR</Link>
                  </div>
                  {expanded === r.id && (
                    <MarkerCanvas
                      instance={{ ...result.pattern, L: r.length, W: r.width }}
                      placements={placements}
                      height="260px"
                    />
                  )}
                </article>
              ))}
            </>
          )}
          <p className={s.note}>
            Mỗi mảnh được thử riêng bằng cách xếp hộp bao và kiểm tra hình học. Số tìm được là phương án khả thi, có thể còn cách
            xếp tốt hơn. Kế hoạch phối hợp chọn tổ hợp mảnh có tổng diện tích nhỏ nhất đủ nhu cầu, dựa trên số sản phẩm đã tìm
            được ở từng mảnh.
          </p>
        </section>
      </div>
    </div>
  )
}
