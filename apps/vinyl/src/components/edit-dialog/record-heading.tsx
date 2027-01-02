import { DialogDescription, DialogTitle } from 'ui/dialog'
import type { VinylRecord } from '../../types'

/**
 * The record that the form edits, as the title of the dialog. The viewer under the dialog
 * shows the cover, and has the title of the album too, so a screen reader also hears "Edit".
 */
export function RecordHeading({ record: { title, artist } }: { record: VinylRecord }) {
	return (
		<>
			<DialogTitle aria-label={`Edit ${title}`} className="line-clamp-2">
				{title}
			</DialogTitle>

			<DialogDescription className="line-clamp-2">{artist}</DialogDescription>
		</>
	)
}
