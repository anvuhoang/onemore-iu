import { Scissors } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MarkerCanvas } from '@/features/layout-viewer'
import { ACCESSORY_TEMPLATES, OffcutSummary, TemplatePicker, useOffcutFill } from '@/features/offcut-reuse'
import { Button } from '@/shared/components'
import { useActiveLayout, useSession } from '@/shared/store/session'
import { DemoEmpty } from '@/shared/demo/DemoParts'
import { useDemoSession } from '@/shared/demo/demo'
import s from './OffcutPage.module.css'

/** ONE MORE LIFE: keep the main layout fixed and look for accessory pieces in what it leaves behind. */
export function OffcutPage() {
  const demo = useDemoSession()
  const instance = useSession((st) => st.instance)
  const layout = useActiveLayout() ?? null
  const [templateId, setTemplateId] = useState(ACCESSORY_TEMPLATES[0].id)
  const template = ACCESSORY_TEMPLATES.find((t) => t.id === templateId)!
  const { result, busy, error, run } = useOffcutFill(instance, layout, template)

  const overlay = useMemo(
    () => (result?.pieces ?? []).map((p) => ({ vertices: p.vertices, label: `Sản phẩm ${p.product}, ${p.pieceId}` })),
    [result],
  )

  if (!instance || !layout) {
    return (
      <div className={s.page}>
        <div className={s.intro}>
          <h1>Vải dư còn cắt được gì?</h1>
          <DemoEmpty
            loading={demo.loading}
            hint="Mở một bộ rập và tạo một sơ đồ ở bàn giác trước. ONE MORE LIFE giữ nguyên sơ đồ đó và tìm chỗ cho rập phụ kiện trong phần vải còn lại."
          />
          <Link to="/" className={s.back}>
            Về bàn giác
          </Link>
        </div>
      </div>
    )
  }

  const report = layout.check.state === 'done' ? layout.check.report : null

  return (
    <div className={s.page}>
      <div className={s.intro}>
        <h1>Vải dư còn cắt được gì?</h1>
        <p>
          Sơ đồ <strong>{layout.label}</strong> được giữ nguyên làm vật cản. Mỗi chi tiết phụ kiện cách mọi mảnh ít nhất 1,001 mm
          và chỉ đếm sản phẩm khi đủ chi tiết. Phần này không làm thay đổi n hay WA chính thức, và không có trong JSON nộp bài.
        </p>
      </div>

      <div className={s.layout}>
        <div className={s.controls}>
          <TemplatePicker value={templateId} onChange={setTemplateId} />
          <Button variant="primary" size="lg" icon={<Scissors />} onClick={run} busy={busy}>
            {busy ? 'Đang tìm chỗ…' : 'Tìm chỗ cắt thêm'}
          </Button>
          {report && !report.valid && (
            <p className={s.warn}>Sơ đồ chính còn {report.violations.length} vi phạm. Nên sửa trước khi tính phần dư.</p>
          )}
          {error && <p className={s.warn}>{error}</p>}
        </div>

        <div className={s.view}>
          <MarkerCanvas
            instance={instance}
            placements={layout.placements}
            overlay={overlay}
            muted={!!result}
            height="clamp(260px, 40vh, 480px)"
          />
          {result && <OffcutSummary result={result} template={template} fabricArea={instance.L * instance.W} />}
        </div>
      </div>
    </div>
  )
}
