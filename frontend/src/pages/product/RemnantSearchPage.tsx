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
type Response = { results: Match[]; searched: number; requested: number }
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
    [expanded, setExpanded] = useState('')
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
              {!result.data.results.length && <p>Chưa tìm được mảnh phù hợp với cấu hình xếp đã thử.</p>}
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
            xếp tốt hơn. Kết quả từ nhiều mảnh chưa được cộng thành một kế hoạch chung.
          </p>
        </section>
      </div>
    </div>
  )
}
