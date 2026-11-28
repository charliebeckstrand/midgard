import api from 'virtual:docs/api/modules/wysiwyg'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import MaxHeight from './max-height.tsx'
import WysiwygPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Separated from './separated.tsx'
import Validation from './validation.tsx'
import WithActions from './with-actions.tsx'
import WithHeadings from './with-headings.tsx'
import WithToolbar from './with-toolbar.tsx'

export default function WysiwygPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={WysiwygPlayground}
				api={api}
				omit={['aria-autocomplete', 'aria-haspopup']}
			/>
			<Example of={WithToolbar} />
			<Example of={WithHeadings} />
			<Example of={Separated} />
			<ExampleControlled of={Controlled} />
			<Example of={WithActions} />
			<Example of={MaxHeight} />
			<Example of={Validation} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
