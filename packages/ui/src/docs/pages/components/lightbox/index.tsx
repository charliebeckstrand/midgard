import api from 'virtual:docs/api/components/lightbox'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import LightboxPlayground from './playground.tsx'
import SinglePhoto from './single-photo.tsx'
import Thumbnails from './thumbnails.tsx'

export default function LightboxPage() {
	return (
		<>
			<ExamplePlayground
				of={LightboxPlayground}
				api={api}
				box="ratio"
				values={{ closable: [false, true], controls: [false, true], thumbnails: [false, true] }}
			/>
			<Example of={SinglePhoto} box="ratio" />
			<Example of={Thumbnails} box="ratio" />
			<ApiTable api={api} />
		</>
	)
}
