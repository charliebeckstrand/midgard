import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/** The record that the form edits: its cover, and its title and artist beside it. */
export function RecordHeading({ record: { title, artist, cover } }: { record: VinylRecord }) {
	return (
		<Flex align="center" gap="lg">
			<CoverArt src={cover && coverUrl(cover, 250)} className="size-16 shrink-0 sm:size-12" />

			<div className="min-w-0">
				<Text as="div" className="line-clamp-2 font-medium">
					{title}
				</Text>

				<Text as="div" tone="muted" className="line-clamp-2">
					{artist}
				</Text>
			</div>
		</Flex>
	)
}
