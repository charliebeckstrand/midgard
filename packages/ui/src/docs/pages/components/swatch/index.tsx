import api from 'virtual:docs/api/components/swatch'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Color from './color.tsx'
import Orientation from './orientation.tsx'
import SwatchPlayground from './playground.tsx'

export default function SwatchPage() {
	return (
		<>
			<ExamplePlayground of={SwatchPlayground} api={api} />
			<Example of={Color} />
			<Example of={Orientation} />
			<ApiTable api={api} />
		</>
	)
}
