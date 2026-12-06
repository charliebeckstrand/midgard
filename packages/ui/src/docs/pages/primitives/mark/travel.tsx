import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { MarkSpeedContext } from '../../../../primitives/mark/context.ts'
import { orderStatuses } from '../../../data/commerce.ts'

const filters = Object.entries(orderStatuses).map(([value, label]) => ({ value, label }))

// The mark of the current filter travels to the next one. It stretches a
// little on the way and arrives at the size of the item in the same motion. With `slowMotion` on, the travel plays at a quarter of its speed.
export default function Travel({ slowMotion }: { slowMotion: boolean }) {
	return (
		<MarkSpeedContext value={slowMotion ? 0.25 : 1}>
			<Segment defaultValue="pending">
				<SegmentControl aria-label="Order status">
					{filters.map(({ value, label }) => (
						<SegmentItem key={value} value={value}>
							{label}
						</SegmentItem>
					))}
				</SegmentControl>
			</Segment>
		</MarkSpeedContext>
	)
}
