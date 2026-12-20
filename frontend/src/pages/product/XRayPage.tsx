import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { pointPolygonDistance } from '@/shared/lib/geometry/distance'
import { bbox, circleBBox } from '@/shared/lib/geometry/polygon'
import type { Instance, Placement, Point } from '@/shared/types/problem'
import { useSession } from '@/shared/store/session'
import { DemoEmpty } from '@/shared/demo/DemoParts'
import { useDemoSession } from '@/shared/demo/demo'
import s from './Product.module.css'
function Drawing({
  instance,
  placements,
  heat = false,
  highlight = new Set<number>(),
}: {
  instance: Instance
  placements: Placement[]
  heat?: boolean
  highlight?: Set<number>
}) {
  const cells = useMemo(() => {
    if (!heat) return []
    const size = Math.max(30, Math.ceil(instance.L / 160)),
      radius = (size * Math.SQRT2) / 2 + 1
    const shapes = placements.map((p) => {
      if ('vertices' in p)
        return { box: bbox(p.vertices), distance: (x: number, y: number) => pointPolygonDistance(x, y, p.vertices) }
      const spec = instance.pieces.find((q) => q.id === p.piece_id),
        r = spec && 'radius' in spec ? spec.radius : 0
      return {
        box: circleBBox(p.center, r),
        distance: (x: number, y: number) => Math.hypot(x - p.center[0], y - p.center[1]) - r,
      }
    })
    const result: Point[] = []
    for (let x = 0; x + size <= instance.L; x += size)
      for (let y = 0; y + size <= instance.W; y += size) {
        const cx = x + size / 2,
          cy = y + size / 2
        if (
          shapes.every(
            ({ box, distance }) =>
              cx < box.minX - radius ||
              cx > box.maxX + radius ||
              cy < box.minY - radius ||
              cy > box.maxY + radius ||
              distance(cx, cy) >= radius,
          )
        )
          result.push([x, y])
      }
    return result.map(([x, y]) => ({ x, y, size }))
  }, [instance, placements, heat])
  return (
    <svg
      role="img"
      aria-label={heat ? 'Bản đồ vùng trống' : 'Sơ đồ'}
      viewBox={'0 0 ' + instance.L + ' ' + instance.W}
      style={{ width: '100%', display: 'block', background: '#f5f6ef' }}
    >
      <g transform={'translate(0 ' + instance.W + ') scale(1 -1)'}>
        {placements.map((p, i) => {
          const fill = highlight.has(p.set_id) ? '#dc9b39' : '#7c8c91'
          if ('vertices' in p)
            return (
              <polygon
                key={i}
                points={p.vertices.map((v) => v.join(',')).join(' ')}
                fill={fill}
                stroke="#45545c"
                strokeWidth={2}
              />
            )
          const q = instance.pieces.find((q) => q.id === p.piece_id)
          return q && 'radius' in q ? <circle key={i} cx={p.center[0]} cy={p.center[1]} r={q.radius} fill={fill} /> : null
        })}
        {cells.map((c) => (
          <rect key={c.x + ':' + c.y} x={c.x} y={c.y} width={c.size} height={c.size} fill="#efbb5c" opacity={0.75} />
        ))}
      </g>
    </svg>
  )
}
export function XRayPage() {
  const demo = useDemoSession()
  const instance = useSession((st) => st.instance),
    layouts = useSession((st) => st.layouts)
  const [beforeId, setBefore] = useState(''),
    [afterId, setAfter] = useState(''),
    [reveal, setReveal] = useState(50),
    [heat, setHeat] = useState(false)
  const a = layouts.find((l) => l.id === beforeId) ?? layouts[1],
    b = layouts.find((l) => l.id === afterId) ?? layouts[0]
  if (!instance || !a || !b)
    return (
      <div className={s.page}>
        <h1>Fabric X-Ray</h1>
        <DemoEmpty loading={demo.loading} hint="Cần hai phương án của cùng bộ rập." />
        <Link to="/">Về bàn giác</Link>
      </div>
    )
  const ar = a.check.state === 'done' ? a.check.report : null,
    br = b.check.state === 'done' ? b.check.report : null
  const ids = new Set(a.placements.map((p) => p.set_id))
  const extra = new Set(b.placements.filter((p) => !ids.has(p.set_id)).map((p) => p.set_id))
  const byPiece = new Map<string, typeof a.placements>()
  for (const piece of a.placements) {
    const key = piece.set_id + ':' + piece.piece_id
    byPiece.set(key, [...(byPiece.get(key) ?? []), piece])
  }
  let changed = 0
  for (const piece of b.placements) {
    const key = piece.set_id + ':' + piece.piece_id
    const candidates = byPiece.get(key) ?? []
    const signature = JSON.stringify('vertices' in piece ? piece.vertices : piece.center)
    const index = candidates.findIndex((old) => JSON.stringify('vertices' in old ? old.vertices : old.center) === signature)
    if (index >= 0) candidates.splice(index, 1)
    else if (!extra.has(piece.set_id)) changed++
  }
  return (
    <div className={s.page}>
      <h1>Fabric X-Ray</h1>
      <p>So sánh trước và sau, làm nổi bật các mã bộ mới.</p>
      <div className={s.actions}>
        <label>
          Trước
          <select value={a.id} onChange={(e) => setBefore(e.target.value)}>
            {layouts.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label} ({l.check.state === 'done' ? l.check.report.n : '…'} bộ)
              </option>
            ))}
          </select>
        </label>
        <label>
          Sau
          <select value={b.id} onChange={(e) => setAfter(e.target.value)}>
            {layouts.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label} ({l.check.state === 'done' ? l.check.report.n : '…'} bộ)
              </option>
            ))}
          </select>
        </label>
      </div>
      <section className={s.card}>
        <label>
          Trước / Sau {reveal}%{' '}
          <input type="range" aria-label="Mức hiển thị sau" value={reveal} onChange={(e) => setReveal(+e.target.value)} />
        </label>
        <label>
          <input type="checkbox" checked={heat} onChange={(e) => setHeat(e.target.checked)} /> Bản đồ vùng trống
        </label>
        <div style={{ position: 'relative' }}>
          <Drawing instance={instance} placements={a.placements} heat={heat} />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              clipPath: 'inset(0 ' + (100 - reveal) + '% 0 0)',
              pointerEvents: 'none',
              background: 'white',
            }}
          >
            <Drawing instance={instance} placements={b.placements} heat={heat} highlight={extra} />
          </div>
        </div>
        <div className={s.stats}>
          <div className={s.stat}>
            Trước<strong>{ar?.n ?? '…'} bộ</strong>
          </div>
          <div className={s.stat}>
            Sau<strong>{br?.n ?? '…'} bộ</strong>
          </div>
          <div className={s.stat}>
            Chênh lệch<strong>{ar && br ? br.n - ar.n : '…'} bộ</strong>
          </div>
        </div>
        <p>Vị trí không trùng khớp trong các mã bộ chung: {changed} mảnh. Đếm theo tọa độ đầu ra.</p>
        <p className={s.note}>
          Ô vàng thể hiện vùng trống bảo thủ theo lưới, không phải chứng nhận rập mới vừa. Mã bộ mới là chỉ dấu trực quan; không
          xác định lịch sử di chuyển solver.
        </p>
      </section>
    </div>
  )
}
