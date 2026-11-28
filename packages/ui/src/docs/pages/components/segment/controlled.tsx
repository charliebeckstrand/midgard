import { useState } from 'react'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Text } from 'ui/text'

const views = [
	{ value: 'list', label: 'List' },
	{ value: 'board', label: 'Board' },
	{ value: 'calendar', label: 'Calendar' },
]

export default function Controlled() {
	const [view, setView] = useState('board')

	return (
		<>
			<Segment value={view} onValueChange={(value) => setView(value ?? 'board')}>
				<SegmentControl aria-label="View">
					{views.map(({ value, label }) => (
						<SegmentItem key={value} value={value}>
							{label}
						</SegmentItem>
					))}
				</SegmentControl>
			</Segment>
			<Text>Value: {views.find(({ value }) => value === view)?.label}</Text>
		</>
	)
}
