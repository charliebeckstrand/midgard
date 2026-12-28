import { cn } from 'ui/core'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import type { VinylRecord } from '../../types'
import type { GridCoverSize } from '../../utilities/collection-settings'
import { coverPhoto } from '../../utilities/cover-photo'
import { coverUrl } from '../../utilities/cover-url'
import { COVER_EDGE, CoverArt } from '../cover-art'

/** The box of a cover for each size: 40px, 60px, and 80px, as `phoneLeadSize` of the Grid has them. */
const BOXES: Readonly<Record<GridCoverSize, string>> = {
	sm: 'size-10',
	md: 'size-15',
	lg: 'size-20',
}

/** Props for {@link CoverCell}. */
export type CoverCellProps = {
	record: VinylRecord
	size: GridCoverSize
	/** The user selects, so a press on the cover belongs to the row. */
	selecting: boolean
}

/** The cover of a row. A press opens it in the viewer. */
export function CoverCell({ record, size, selecting }: CoverCellProps) {
	const box = cn(BOXES[size], 'shrink-0 rounded-xs')

	if (record.cover === undefined || selecting) {
		return <CoverArt src={record.cover && coverUrl(record.cover, 250)} className={box} />
	}

	return (
		<Lightbox photos={[coverPhoto(record.cover, record.title, 250)]} aria-label="Cover" closable>
			<LightboxTrigger className={cn(box, COVER_EDGE)} />
		</Lightbox>
	)
}
