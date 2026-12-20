import type { Layout } from '@/shared/types/layout'
import type { Instance } from '@/shared/types/problem'

export interface ReportInput {
  instance: Instance
  instanceName: string | null
  layout: Layout
  /** SHA-256 of the exported placements JSON, tying the report to one file. */
  placementsSha256: string
  generatedAt: Date
}

const esc = (v: string) =>
  v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const num = (v: number, digits = 0) => v.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

/** One printable HTML page summarising a checked layout. Numbers come only from the local check report. */
export function buildReportHtml({ instance, instanceName, layout, placementsSha256, generatedAt }: ReportInput) {
  const report = layout.check.state === 'done' ? layout.check.report : null
  const verdict = !report
    ? 'Chưa có kết quả kiểm tra'
    : report.valid
      ? 'Hợp lệ theo checker trong web'
      : `Không hợp lệ: ${report.violations.length} vi phạm`
  const rows: [string, string][] = [
    ['Đề / input', instanceName ?? 'Chưa đặt tên'],
    ['Khổ vải', `${num(instance.L)} × ${num(instance.W)} mm`],
    ['Phương án', layout.label],
    ['Số bộ hoàn chỉnh (n)', report ? num(report.n) : '—'],
    ['Số mảnh đã đặt', num(layout.placements.length)],
    ['Diện tích vải thừa (WA)', report ? `${num(report.wa)} mm²` : '—'],
    ['Tỉ lệ sử dụng vải', report ? `${num(report.utilization * 100, 2)} %` : '—'],
    ['Thời gian solver', layout.runtimeS != null ? `${num(layout.runtimeS, 1)} giây` : 'Không có'],
    ['Kiểm tra', verdict],
    ['SHA-256 file placements', placementsSha256],
  ]
  const issues =
    report?.violations
      .slice(0, 10)
      .map((v) => `<li>${esc(v.message)}</li>`)
      .join('') ?? ''
  return `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><title>Báo cáo ONE MORE</title>
<style>body{font:14px/1.5 system-ui,sans-serif;max-width:720px;margin:32px auto;color:#1c2430}
h1{font-size:22px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:16px 0}
th,td{border-bottom:1px solid #d8dde4;padding:6px 8px;text-align:left;vertical-align:top}
th{width:40%;font-weight:600}td{font-variant-numeric:tabular-nums;word-break:break-all}
.note{color:#5b6573;font-size:12px}@media print{body{margin:0}}</style></head>
<body><h1>ONE MORE · Báo cáo giác sơ đồ</h1>
<p class="note">Tạo lúc ${esc(generatedAt.toLocaleString('vi-VN'))}</p>
<table>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
${issues ? `<h2>Vi phạm (tối đa 10)</h2><ul>${issues}</ul>` : ''}
<p class="note">Các số trên do checker trong web tính trên đúng file placements có mã SHA-256 ở bảng. Đây không phải xác nhận của checker BTC; hãy nộp file lên checker chính thức để đối chiếu.</p>
</body></html>`
}
