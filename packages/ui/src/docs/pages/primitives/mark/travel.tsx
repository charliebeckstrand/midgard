import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { orderStatuses } from '../../../data/commerce.ts'

const filters = Object.entries(orderStatuses).map(([value, label]) => ({ value, label }))

// The mark of the current filter travels to the next one. Its leading edge
// moves first, so the mark stretches a little on the way and settles on the
// item. With `animate` off, the mark paints at the next item with no travel.
export default function Travel({ animate }: { animate: boolean }) {
	return (
		<Segment defaultValue="pending">
			<SegmentControl aria-label="Order status" animate={animate}>
				{filters.map(({ value, label }) => (
					<SegmentItem key={value} value={value}>
						{label}
					</SegmentItem>
				))}
			</SegmentControl>
		</Segment>
	)
}
