import { Text } from 'ui/text'
import type { VinylRecord } from '../../types'

/** Props for {@link RecordTitle}. */
export type RecordTitleProps = Pick<VinylRecord, 'title' | 'artist'>

/** The title and the artist of the record that a drawer changes, under the header of the drawer. */
export function RecordTitle({ title, artist }: RecordTitleProps) {
	return (
		<div className="min-w-0">
			<Text as="div" className="line-clamp-2 font-medium">
				{title}
			</Text>

			<Text as="div" tone="muted" className="line-clamp-2">
				{artist}
			</Text>
		</div>
	)
}
