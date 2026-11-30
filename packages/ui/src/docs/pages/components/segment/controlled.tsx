import { useState } from 'react'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'

export default function Controlled() {
	const [value, setValue] = useState<string | null>('list')

	return (
		<Segment value={value} onValueChange={setValue}>
			<SegmentControl aria-label="View">
				<SegmentItem value="list">List</SegmentItem>
				<SegmentItem value="board">Board</SegmentItem>
				<SegmentItem value="calendar">Calendar</SegmentItem>
			</SegmentControl>
		</Segment>
	)
}
