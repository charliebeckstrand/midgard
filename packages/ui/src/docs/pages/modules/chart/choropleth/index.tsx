import { Example } from '../../../../kit/index.ts'
import Animated from './animated.tsx'
import Basic from './basic.tsx'
import SelectRegions from './select-regions.tsx'

export default function ChoroplethTab() {
	return (
		<>
			<Example of={Basic} />
			<Example of={SelectRegions} />
			<Example of={Animated} remount="replay" />
		</>
	)
}
