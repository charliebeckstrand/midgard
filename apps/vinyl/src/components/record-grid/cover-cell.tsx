import type { VinylRecord } from '../../types'
import type { GridCoverSize, RecordPicture } from '../../utilities/collection-settings'
import { CoverArt } from '../cover-art'
import { VinylDisc } from '../vinyl-disc'

/** The box of a cover for each size: 40px, 60px, and 80px, as `phoneLeadSize` of the Grid has them. */
const BOXES: Readonly<Record<GridCoverSize, string>> = {
	sm: 'size-10',
	md: 'size-15',
	lg: 'size-20',
}

/** Props for {@link CoverCell}. */
export type CoverCellProps = {
	record: VinylRecord
	/** What the list shows of the record. */
	picture: RecordPicture
	size: GridCoverSize
}

/** A press on the picture belongs to its row. */
export function CoverCell({ record, picture, size }: CoverCellProps) {
	return picture === 'record' ? (
		<VinylDisc format={record.format} className={BOXES[size]} />
	) : (
		<CoverArt only="grid" src={record.cover?.thumbnail} className={BOXES[size]} />
	)
}
