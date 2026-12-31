import { cn } from 'ui/core'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import type { VinylRecord } from '../../types'
import type { GridCoverSize, RecordPicture } from '../../utilities/collection-settings'
import { coverPhoto } from '../../utilities/cover-photo'
import { COVER_EDGE, CoverArt } from '../cover-art'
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
	/** The user selects, so a press on the cover belongs to the row. */
	selecting: boolean
}

/** The picture of a row. A press on a cover opens it in the viewer, and a press on a disc belongs to the row. */
export function CoverCell({ record, picture, size, selecting }: CoverCellProps) {
	if (picture === 'record') return <VinylDisc format={record.format} className={BOXES[size]} />

	const box = cn(BOXES[size], 'shrink-0 rounded-xs')

	if (record.cover === undefined || selecting) {
		return <CoverArt src={record.cover?.thumbnail} className={box} />
	}

	return (
		<Lightbox photos={[coverPhoto(record.cover, record.title)]} aria-label="Cover" closable>
			<LightboxTrigger thumbnailMedia="(width >= 40rem)" className={cn(box, COVER_EDGE)} />
		</Lightbox>
	)
}
