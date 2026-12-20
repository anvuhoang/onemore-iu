import type { Placement } from '@/shared/types/problem'
import { sha256 } from './file'
import { serializePlacements } from './problemJson'

/** The submission file text, exactly as ExportPanel downloads it. */
export const submissionText = (placements: Placement[]) => serializePlacements({ placements })

/** SHA-256 of the submission file text: the same value ExportPanel shows for the downloaded file. */
export const placementsFingerprint = (placements: Placement[]) => sha256(submissionText(placements))
