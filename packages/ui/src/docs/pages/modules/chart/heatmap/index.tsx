import { Example } from '../../../../kit/index.ts'
import Activity from './activity.tsx'
import Animated from './animated.tsx'
import AxisTitles from './axis-titles.tsx'
import SelectACell from './select-a-cell.tsx'

export default function HeatmapTab() {
	return (
		<>
			<Example of={Activity} />
			<Example of={SelectACell} />
			<Example of={AxisTitles} />
			<Example of={Animated} remount="replay" />
		</>
	)
}
