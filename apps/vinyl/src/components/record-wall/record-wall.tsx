import { inPlaceClick } from 'shared/in-place-click'
import { Link } from 'ui/link'
import { Columns } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/** Props for {@link RecordWall}. */
export type RecordWallProps = {
	records: readonly VinylRecord[]
	/** The address that opens a record. */
	recordHref: (id: string) => string
	/** Fires with the id of the record that the reader opens. */
	onOpen: (id: string) => void
}

/** The covers of the collection, each with its title and its artist. A press opens the record. */
export function RecordWall({ records, recordHref, onOpen }: RecordWallProps) {
	return (
		<Columns columns={{ initial: 2, sm: 3, lg: 4, xl: 6 }} gap="xl" className="px-6 pt-2 pb-6">
			{records.map((record) => (
				<Link
					key={record.id}
					href={recordHref(record.id)}
					onClick={inPlaceClick(() => onOpen(record.id))}
					className="block min-w-0"
				>
					<Stack gap="sm">
						<CoverArt
							src={record.cover && coverUrl(record.cover, 500)}
							className="aspect-square w-full"
						/>

						<div>
							<Text as="div" className="truncate font-medium">
								{record.title}
							</Text>

							<Text as="div" tone="muted" className="truncate">
								{record.artist}
							</Text>
						</div>
					</Stack>
				</Link>
			))}
		</Columns>
	)
}
