import api from 'virtual:docs/api/components/banner'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Closable from './closable.tsx'
import Color from './color.tsx'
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
				omit={['open', 'closable', 'sticky', 'announceOnMount', 'color']}
			/>
			<Example of={WithDescription} />
			<Example of={WithActions} />
			<Example of={Closable} />
			<Example of={Color} />
			<Example of={Sticky} />
			<ApiTable api={api} />
		</>
	)
}
