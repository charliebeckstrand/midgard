import { Example } from '../../../../kit/index.ts'
import Animated from './animated.tsx'
import MultiSeries from './multi-series.tsx'
import SelectPoints from './select-points.tsx'

export default function ScatterTab() {
	return (
		<>
			<Example of={MultiSeries} />
			<Example of={SelectPoints} />
			<Example of={Animated} remount="replay" />
		</>
	)
}
