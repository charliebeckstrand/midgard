import { Example, FrameDefaults } from '../../../../kit/index.ts'
import { legendPlacements } from '../data.ts'
import Animated from './animated.tsx'
import CalloutLabels from './callout-labels.tsx'
import CustomColors from './custom-colors.tsx'
import LegendPlacement from './legend-placement.tsx'
import NoLabels from './no-labels.tsx'
import SegmentLabels from './segment-labels.tsx'
import Texture from './texture.tsx'

export default function PieTab() {
	// A pie is as tall as it is wide. A fixed start width makes sure
	// that it does not fill a wide screen.
	return (
		<FrameDefaults startWidth="40rem">
			<Example of={NoLabels} />
			<Example of={SegmentLabels} />
			<Example of={CalloutLabels} />
			<Example of={CustomColors} />
			<Example of={Texture} />
			<Example
				of={LegendPlacement}
				controls={{ placement: { label: 'Legend', start: 'right', options: legendPlacements } }}
			/>
			<Example of={Animated} remount="replay" />
		</FrameDefaults>
	)
}
