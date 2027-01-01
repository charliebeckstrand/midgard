import type { VinylRecord } from '../../types'
import type { RecordPicture } from '../../utilities/collection-settings'
import { CoverArt } from '../cover-art'
import { PickMark } from '../pick-mark'
import { VinylDisc } from '../vinyl-disc'

/** Props for {@link PhonePicture}. */
export type PhonePictureProps = {
	record: VinylRecord
	/** What the list shows of the record. */
	picture: RecordPicture
	/** Whether the user chose the record, or `undefined` while the user does not select. */
	picked?: boolean
	/** Load the visible thumbnail as soon as the browser receives the row. */
	eager?: boolean
}

/** The picture of a row on a phone. It has no viewer of its own, because a press belongs to the row, and the open record has the viewer. */
export function PhonePicture({
	record: { cover, format },
	picture,
	picked,
	eager,
}: PhonePictureProps) {
	return (
		<span className="relative block size-full">
			{picture === 'record' ? (
				<VinylDisc format={format} className="size-full" />
			) : (
				<CoverArt only="phone" eager={eager} src={cover?.thumbnail} className="size-full" />
			)}

			{picked !== undefined && <PickMark picked={picked} className="absolute end-1 top-1 size-5" />}
		</span>
	)
}
