import { Example } from '../../../../kit/index.ts'
import Animated from './animated.tsx'
import PointClick from './point-click.tsx'
import SizeEncoding from './size-encoding.tsx'

export default function BubbleTab() {
	return (
		<>
			<Example of={SizeEncoding} />
			<Example of={PointClick} />
			<Example of={Animated} remount="replay" />
		</>
	)
}
