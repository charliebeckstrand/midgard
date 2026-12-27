import { Flex } from 'ui/structure/flex'
import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'
import { RecordTitle } from '../record-title'

/** The record that the form edits: its cover, and its title and artist beside it. */
export function RecordHeading({ record: { title, artist, cover } }: { record: VinylRecord }) {
	return (
		<Flex align="center" gap="lg">
			<CoverArt src={cover && coverUrl(cover, 250)} className="size-16 shrink-0 sm:size-12" />

			<RecordTitle title={title} artist={artist} />
		</Flex>
	)
}
