import { Link } from 'react-router-dom'
import { useEffect, useState, type FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { request } from '@/shared/api/client'
import { useSession } from '@/shared/store/session'
import { ACCESSORY_TEMPLATES } from '@/features/offcut-reuse/utils/offcut'
import { fillOffcutsInWorker } from '@/features/offcut-reuse/worker/offcutClient'
import s from './Product.module.css'
type Row = {
  id: string
  name: string
  material: string
  color: string
  location: string
  length: number
  width: number
  source: string
  status: 'available' | 'reserved' | 'used'
  parent_id: string | null
  has_layout: boolean
}
const offcutChecks = {
  layout: 'Đã kiểm phần dư không chồng lên sơ đồ cắt đã lưu.',
  size: 'Mảnh gốc chưa có sơ đồ cắt đã lưu, nên chỉ kiểm được kích thước.',
}
const names = { available: 'Còn kho', reserved: 'Đã giữ chỗ', used: 'Đã sử dụng' }
export function PassportPage() {
  const source = useSession((st) => st.instanceName)
  const [items, setItems] = useState<Row[]>([]),
    [selected, setSelected] = useState(new URLSearchParams(location.search).get('id') ?? ''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [fit, setFit] = useState<{ id: string; value: number } | null>(null),
    [query, setQuery] = useState(''),
    [templateId, setTemplateId] = useState(ACCESSORY_TEMPLATES[0].id),
    [offcutNote, setOffcutNote] = useState({ id: '', text: '' })
  async function reload() {
    try {
      setItems(await request<Row[]>('/remnants'))
    } catch (e) {
      setError(String(e))
    }
  }
  useEffect(() => {
    void request<Row[]>('/remnants')
      .then(setItems)
      .catch((e) => setError(String(e)))
  }, [])
  const item = items.find((r) => r.id === selected)
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const form = e.currentTarget,
      d = Object.fromEntries(new FormData(form))
    try {
      const row = await request<Row>('/remnants', {
        method: 'POST',
        body: JSON.stringify({ ...d, length: Number(d.length), width: Number(d.width) }),
      })
      setSelected(row.id)
      await reload()
      form.reset()
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  async function change(status: Row['status']) {
    if (!item) return
    try {
      await request('/remnants/' + item.id, { method: 'PATCH', body: JSON.stringify({ status }) })
      await reload()
    } catch (e) {
      setError(String(e))
    }
  }
  async function recordOffcut(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!item) return
    setBusy(true)
    setError('')
    setOffcutNote({ id: '', text: '' })
    const form = e.currentTarget,
      d = Object.fromEntries(new FormData(form))
    try {
      const row = await request<Row & { check: keyof typeof offcutChecks }>('/remnants/' + item.id + '/offcuts', {
        method: 'POST',
        body: JSON.stringify({ length: Number(d.length), width: Number(d.width), location: d.location }),
      })
      await reload()
      setSelected(row.id)
      setOffcutNote({ id: row.id, text: offcutChecks[row.check] })
      form.reset()
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  async function check() {
    if (!item) return
    setBusy(true)
    try {
      const r = await fillOffcutsInWorker(
        { L: item.length, W: item.width, pieces: [] },
        [],
        ACCESSORY_TEMPLATES.find((t) => t.id === templateId)!,
      )
      setFit({ id: item.id + ':' + templateId, value: r.products })
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={s.page}>
      <h1>Digital Fabric Passport</h1>
      <Link to="/tim-vai">Tìm vải dư theo rập →</Link>
      <p>Đăng ký mảnh vải đo thực tế, tra cứu QR và cập nhật tồn kho.</p>
      {error && <p role="alert">{error}</p>}
      <div className={s.grid}>
        <form className={s.card} onSubmit={add}>
          <h2>Đăng ký mảnh dư</h2>
          <div className={s.fields}>
            <label>
              Tên mảnh
              <input required name="name" maxLength={100} />
            </label>
            <label>
              Chất liệu
              <input required name="material" maxLength={100} />
            </label>
            <label>
              Màu
              <input name="color" maxLength={80} />
            </label>
            <label>
              Vị trí kho
              <input name="location" maxLength={100} />
            </label>
            <label>
              Dài sử dụng (mm)
              <input required type="number" min="1" max="6000" name="length" />
            </label>
            <label>
              Rộng sử dụng (mm)
              <input required type="number" min="1" max="1500" name="width" />
            </label>
            <label>
              Nguồn đơn hàng
              <input name="source" defaultValue={source ?? ''} maxLength={200} />
            </label>
            <button disabled={busy}>Lưu mảnh vải</button>
          </div>
        </form>
        <section className={s.card}>
          <h2>Kho vật liệu</h2>
          <label>
            Tìm mảnh
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tên, vật liệu, mã QR" />
          </label>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Mảnh</th>
                <th>Kích thước</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {items
                .filter((r) =>
                  [r.name, r.material, r.id, r.color, r.location].join(' ').toLowerCase().includes(query.toLowerCase()),
                )
                .map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button onClick={() => setSelected(r.id)}>{r.name}</button>
                    </td>
                    <td>
                      {r.length} × {r.width}
                    </td>
                    <td>{names[r.status]}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {item && (
            <div>
              <h2>{item.name}</h2>
              <QRCodeSVG value={location.origin + '/kho-vai?id=' + item.id} size={126} />
              <p>{item.id}</p>
              <p>Nguồn: {item.source || 'Chưa ghi'}</p>
              <p>
                {item.material} · {item.color} · {item.location} · {names[item.status]}
              </p>
              {item.has_layout && <p>Có sơ đồ cắt đã qua checker, lưu khi giữ chỗ từ trang Tìm vải.</p>}
              {offcutNote.id === item.id && <p role="status">{offcutNote.text}</p>}
              <div className={s.actions}>
                <button disabled={item.status !== 'available'} onClick={() => change('reserved')}>
                  Giữ chỗ
                </button>
                <button disabled={item.status !== 'reserved'} onClick={() => change('available')}>
                  Bỏ giữ chỗ
                </button>
                <button disabled={item.status === 'used'} onClick={() => change('used')}>
                  Xác nhận đã dùng
                </button>
                <label>
                  Mẫu phụ kiện
                  <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                    {ACCESSORY_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button disabled={busy || item.status === 'used'} onClick={check}>
                  Thử cắt phụ kiện
                </button>
              </div>
              {fit?.id === item.id + ':' + templateId && <p>{fit.value} sản phẩm hoàn chỉnh có thể xếp.</p>}
              {item.parent_id && (
                <p>
                  Mảnh gốc:{' '}
                  <button onClick={() => setSelected(item.parent_id!)}>
                    {items.find((r) => r.id === item.parent_id)?.name ?? item.parent_id}
                  </button>
                </p>
              )}
              {items.some((r) => r.parent_id === item.id) && (
                <div>
                  <h3>Phần dư đã ghi nhận</h3>
                  <ul>
                    {items
                      .filter((r) => r.parent_id === item.id)
                      .map((r) => (
                        <li key={r.id}>
                          <button onClick={() => setSelected(r.id)}>{r.name}</button> · {r.length} × {r.width} mm ·{' '}
                          {names[r.status]}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              <form onSubmit={recordOffcut} aria-label="Ghi nhận phần dư">
                <h3>Ghi nhận phần dư sau khi cắt</h3>
                <p className={s.note}>
                  {item.has_layout
                    ? 'Phần dư phải nằm ở một góc mảnh gốc và không chồng lên sơ đồ cắt đã lưu.'
                    : 'Mảnh này chưa có sơ đồ cắt đã lưu, nên chỉ kiểm được phần dư không lớn hơn mảnh gốc.'}
                </p>
                <div className={s.fields}>
                  <label>
                    Dài đo được (mm)
                    <input required type="number" min="1" max={Math.max(item.length, item.width)} name="length" />
                  </label>
                  <label>
                    Rộng đo được (mm)
                    <input required type="number" min="1" max={Math.max(item.length, item.width)} name="width" />
                  </label>
                  <label>
                    Vị trí cất (để trống nếu giữ nguyên)
                    <input name="location" maxLength={100} />
                  </label>
                  <button disabled={busy}>Tạo hồ sơ phần dư</button>
                </div>
                <p className={s.note}>Hồ sơ con giữ chất liệu, màu và liên kết về mảnh gốc; mảnh gốc chuyển sang Đã sử dụng.</p>
              </form>
              <p className={s.note}>QR dẫn về web hiện tại. Kích thước là vùng chữ nhật sử dụng được do người dùng xác nhận.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
