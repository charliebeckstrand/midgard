import { Text } from 'ui/text'
import { formatRecordCount } from '../../utilities/record-count'

/** The number of records of a row of a menu. The eye reads the number alone, and a screen reader the words. */
export function MenuCount({ count }: { count: number }) {
	return (
		<Text as="span" tone="muted">
			<span aria-hidden="true">{count}</span>

			<span className="sr-only">{formatRecordCount(count)}</span>
		</Text>
	)
}
