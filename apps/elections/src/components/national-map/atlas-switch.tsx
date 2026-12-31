'use client'

import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { useAtlasChoice } from './context'

/**
 * The switch between the atlases of a country whose regions cover the land more
 * than once, such as the general and the Māori electorates of New Zealand. It
 * sits beside the office switch. A country with one atlas has no switch.
 *
 * @param labels - The labels of the atlases (`atlasLabels`), which the server
 * gives, so the switch loads no shapes.
 */
export function AtlasSwitch({ labels }: { labels: readonly string[] }) {
	const { label, onAtlasChange } = useAtlasChoice()

	const [first] = labels

	if (first === undefined) return null

	return (
		<Segment
			value={label ?? first}
			onValueChange={(next) => {
				if (next !== null) onAtlasChange(next)
			}}
			className="min-w-0"
		>
			<SegmentControl aria-label="Map">
				{labels.map((name) => (
					<SegmentItem key={name} value={name}>
						{name}
					</SegmentItem>
				))}
			</SegmentControl>
		</Segment>
	)
}
