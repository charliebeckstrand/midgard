import { Text } from 'ui/text'
import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/**
 * The record that the form edits: its cover, and its title and artist beside it.
 *
 * The cover is as large as a photo of the form. `FileUploadGrid` fits as many
 * photos in a row as it can, each at least 88 px wide and 20 px apart, so their
 * size changes with the screen. This row thus has the width of the grid of the
 * photos, and tracks that hold a photo and the space after it. The padding at the
 * end is the frame of the section on its two sides.
 */
export function RecordHeading({ record: { title, artist, cover } }: { record: VinylRecord }) {
	return (
		<div className="border-e-2 border-transparent density-pe-[4,6,8,10,12]">
			{/* The grid of the photos has 14 px at its end for a remove button, and no space after its last photo. */}
			<div className="-me-1.5 grid grid-cols-[repeat(auto-fill,minmax(--spacing(27),1fr))] items-center">
				<div className="pe-5">
					<CoverArt
						src={cover && coverUrl(cover, 500)}
						className="aspect-square w-full rounded-lg"
					/>
				</div>

				<div className="col-start-2 -col-end-1 min-w-0">
					<Text as="div" className="line-clamp-2 font-medium">
						{title}
					</Text>

					<Text as="div" tone="muted" className="line-clamp-2">
						{artist}
					</Text>
				</div>
			</div>
		</div>
	)
}
