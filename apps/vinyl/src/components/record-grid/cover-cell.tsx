import { cn } from 'ui/core'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import type { VinylRecord } from '../../types'
import type { GridCoverSize } from '../../utilities/collection-settings'
import { coverPhoto } from '../../utilities/cover-photo'
import { CoverArt } from '../cover-art'

/** The box of a cover for each size: 40px, 56px, and 80px, as `phoneLeadSize` of the Grid has them. */
const BOXES: Readonly<Record<GridCoverSize, string>> = {
	sm: 'size-10',
	md: 'size-14',
	lg: 'size-20',
}

/** The cover of a row. A press opens it in the viewer. */
export function CoverCell({ record, size }: { record: VinylRecord; size: GridCoverSize }) {
	const box = cn(BOXES[size], 'shrink-0 rounded-xs')

	if (record.cover === undefined) return <CoverArt className={box} />

	return (
		<Lightbox photos={[coverPhoto(record.cover, record.title, 250)]} aria-label="Cover" closable>
			<LightboxTrigger className={box} />
		</Lightbox>
	)
}
