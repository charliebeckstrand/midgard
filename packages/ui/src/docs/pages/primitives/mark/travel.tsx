import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { orderStatuses } from '../../../data/commerce.ts'

const filters = Object.entries(orderStatuses).map(([value, label]) => ({ value, label }))

// The mark of the current filter travels to the next one. Its leading edge
// moves first, so the mark stretches a little on the way and settles on the
// item.
export default function Travel() {
	return (
		<Segment defaultValue="pending">
			<SegmentControl aria-label="Order status">
				{filters.map(({ value, label }) => (
					<SegmentItem key={value} value={value}>
						{label}
					</SegmentItem>
				))}
			</SegmentControl>
		</Segment>
	)
}
