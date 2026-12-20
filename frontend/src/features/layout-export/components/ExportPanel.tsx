import { Copy, Download } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button, Hint } from '@/shared/components'
import { downloadText, sha256 } from '@/shared/lib/file'
import { submissionText } from '@/shared/lib/fingerprint'
import { fmtInt } from '@/shared/lib/format'
import type { Placement } from '@/shared/types/problem'
import s from './ExportPanel.module.css'

interface Props {
  placements: Placement[]
  /** Input file name, used to name the download. */
  baseName: string | null
}

/** The submission file: download, copy, and a fingerprint to tie it to checker screenshots. */
export function ExportPanel({ placements, baseName }: Props) {
  const text = useMemo(() => submissionText(placements), [placements])
  const [hash, setHash] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    sha256(text).then(setHash)
  }, [text])

  const base = (baseName ?? 'layout').replace(/\.json$/i, '')
  const preview = text.split('\n').slice(0, 14).join('\n')

  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className={s.json}>
      <div className={s.jsonActions}>
        <Button variant="primary" icon={<Download />} onClick={() => downloadText(`${base}.placements.json`, text)}>
          Tải placements.json
        </Button>
        <Button icon={<Copy />} onClick={copy}>
          {copied ? 'Đã chép' : 'Chép JSON'}
        </Button>
      </div>
      <Hint>
        Tọa độ in 9 chữ số thập phân. {fmtInt(placements.length)} mảnh, {fmtInt(text.length / 1024)} KB.
        {hash && (
          <>
            {' '}
            SHA-256: <code className={s.hash}>{hash.slice(0, 16)}…</code>
          </>
        )}
      </Hint>
      <pre className={s.code}>
        {preview}
        {'\n…'}
      </pre>
    </div>
  )
}
