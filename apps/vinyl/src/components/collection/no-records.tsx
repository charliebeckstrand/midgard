import { Button } from 'ui/button'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

/** Props for {@link NoRecords}. */
type NoRecordsProps = {
	/** How many records the page has with no filter. */
	total: number
	/** Why the page has none with no filter. */
	emptyText: string
	onShowAll: () => void
	onClearFilters: () => void
}

/** A folder, an artist, or a filter with no record, and the way out of it. */
export function NoRecords({ total, emptyText, onShowAll, onClearFilters }: NoRecordsProps) {
	return (
		<Flex justify="center" align="center" className="grow px-6 pb-24">
			<Stack align="center" gap="lg">
				<Text tone="muted">{total === 0 ? emptyText : 'No records match.'}</Text>

				<Button variant="soft" onClick={total === 0 ? onShowAll : onClearFilters}>
					{total === 0 ? 'Show all' : 'Clear filters'}
				</Button>
			</Stack>
		</Flex>
	)
}
