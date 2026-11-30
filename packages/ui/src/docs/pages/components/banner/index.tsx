import api from 'virtual:docs/api/components/banner'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Color from './color.tsx'
import Controlled from './controlled.tsx'
import BannerPlayground from './playground.tsx'
import Sticky from './sticky.tsx'
import WithActions from './with-actions.tsx'
import WithDescription from './with-description.tsx'

export default function BannerPage() {
	return (
		<>
			<ExamplePlayground
				of={BannerPlayground}
				api={api}
				omit={['closable', 'sticky', 'announceOnMount', 'color']}
			/>
			<Example of={WithDescription} />
			<Example of={WithActions} />
			<Example of={Color} />
			<Example of={Sticky} />
			<ExampleControlled of={Controlled} remount="reset" />
			<ApiTable api={api} />
		</>
	)
}
