import { Example, FrameDefaults } from '../../../../kit/index.ts'
import Animated from './animated.tsx'
import Basic from './basic.tsx'
import CenterContent from './center-content.tsx'
import Texture from './texture.tsx'

export default function DonutTab() {
	// A donut is as tall as it is wide. A fixed start width makes sure
	// that it does not fill a wide screen.
	return (
		<FrameDefaults startWidth="40rem">
			<Example of={Basic} />
			<Example of={CenterContent} />
			<Example of={Texture} />
			<Example of={Animated} remount="replay" />
		</FrameDefaults>
	)
}
