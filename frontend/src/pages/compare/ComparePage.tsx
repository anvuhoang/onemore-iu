import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CompareSummary } from '@/features/layout-compare'
import { MarkerCanvas } from '@/features/layout-viewer'
import { NotchMeter } from '@/shared/components'
import { fmtArea, fmtPct, fmtSeconds } from '@/shared/lib/format'
import { summarize } from '@/shared/lib/metrics'
import { useSession } from '@/shared/store/session'
import type { Layout } from '@/shared/types/layout'
import { DemoEmpty } from '@/shared/demo/DemoParts'
import { useDemoSession } from '@/shared/demo/demo'
import s from './ComparePage.module.css'

const side = (l: Layout) => (l.check.state === 'done' ? { ...l.check.report, runtimeS: l.runtimeS } : null)

export function ComparePage() {
  const demo = useDemoSession()
  const instance = useSession((st) => st.instance)
  const layouts = useSession((st) => st.layouts)
  const [aId, bId] = useSession((st) => st.compare)
  const setCompare = useSession((st) => st.setCompare)
  const summary = useMemo(() => (instance ? summarize(instance) : null), [instance])

  if (!instance || !summary || layouts.length < 2) {
    return (
      <div className={s.page}>
        <div className={s.intro}>
          <h1>So sánh hai phương án</h1>
          <DemoEmpty
            loading={demo.loading}
            hint={`Cần ít nhất hai sơ đồ trên cùng một bộ rập, ví dụ một lần chạy chế độ cơ sở và một lần chạy tối ưu. Hiện có ${layouts.length} phương án.`}
          />
          <Link to="/" className={s.back}>
            Về bàn giác để tạo thêm
          </Link>
        </div>
      </div>
    )
  }

  const a = layouts.find((l) => l.id === aId) ?? layouts[1]
  const b = layouts.find((l) => l.id === bId) ?? layouts[0]
  const ra = a.check.state === 'done' ? a.check.report : null
  const rb = b.check.state === 'done' ? b.check.report : null

  return (
    <div className={s.page}>
      <div className={s.intro}>
        <h1>So sánh hai phương án</h1>
        <p>
          Cùng bộ rập, cùng khổ vải. Chênh lệch tính theo cách xếp hạng của đề: WA nhỏ hơn thắng, WA bằng nhau thì xét thời gian.
        </p>
      </div>

      <CompareSummary a={side(a)} b={side(b)} />

      <div className={s.grid}>
        {[
          { slot: 0 as const, layout: a, report: ra, other: rb },
          { slot: 1 as const, layout: b, report: rb, other: ra },
        ].map(({ slot, layout, report, other }) => (
          <section key={slot} className={s.col} aria-label={`Phương án ${slot === 0 ? 'A' : 'B'}`}>
            <div className={s.colHead}>
              <span className={s.slot}>{slot === 0 ? 'A' : 'B'}</span>
              <select
                value={layout.id}
                onChange={(e) => setCompare(slot, e.target.value)}
                aria-label={`Chọn phương án ${slot === 0 ? 'A' : 'B'}`}
              >
                {layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <MarkerCanvas
              instance={instance}
              placements={layout.placements}
              flagged={report?.flagged}
              height="clamp(200px, 26vh, 300px)"
            />
            <NotchMeter value={report?.n ?? 0} bound={summary.gapBound} reference={other?.n} />
            <dl className={s.stats}>
              <div>
                <dt>WA</dt>
                <dd className="num">{report ? `${fmtArea(report.wa)} mm²` : '…'}</dd>
              </div>
              <div>
                <dt>Tỉ lệ sử dụng</dt>
                <dd className="num">{report ? fmtPct(report.utilization) : '…'}</dd>
              </div>
              <div>
                <dt>Thời gian solver</dt>
                <dd className="num">{layout.runtimeS != null ? fmtSeconds(layout.runtimeS) : 'Không có'}</dd>
              </div>
              <div>
                <dt>Kiểm tra</dt>
                <dd>{report ? (report.valid ? 'Hợp lệ' : `${report.violations.length} vi phạm`) : '…'}</dd>
              </div>
            </dl>
          </section>
        ))}
      </div>
    </div>
  )
}
