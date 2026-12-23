import api from 'virtual:docs/api/components/drawer'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import FitContent from './fit-content.tsx'
import DrawerPlayground from './playground.tsx'
import Resize from './resize.tsx'

export default function DrawerPage() {
	return (
		<FrameDefaults viewport>
			<ExamplePlayground of={DrawerPlayground} api={api} component="DrawerPanel" />
			<Example of={FitContent} />
			<Example of={Resize} />
			<ExampleControlled of={Controlled} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
