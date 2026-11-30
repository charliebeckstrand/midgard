import { Example } from '../../../../kit/index.ts'
import Animated from './animated.tsx'
import Basic from './basic.tsx'

export default function ChoroplethTab() {
	return (
		<>
			<Example of={Basic} />
			<Example of={Animated} remount="replay" />
		</>
	)
}
