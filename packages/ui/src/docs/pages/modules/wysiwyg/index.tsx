import api from 'virtual:docs/api/modules/wysiwyg'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import KeyboardShortcuts from './keyboard-shortcuts.tsx'
import MaxHeight from './max-height.tsx'
import WysiwygPlayground from './playground.tsx'
import Separated from './separated.tsx'
import Validation from './validation.tsx'
import WithActions from './with-actions.tsx'
import WithCompletions from './with-completions.tsx'
import WithHeadings from './with-headings.tsx'
import WithRanges from './with-ranges.tsx'
import WithToolbar from './with-toolbar.tsx'
import Wrapped from './wrapped.tsx'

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
			<Example of={Wrapped} />
			<Example of={Separated} />
			<ExampleControlled of={Controlled} />
			<Example of={WithActions} />
			<Example of={WithRanges} />
			<Example of={WithCompletions} />
			<Example of={KeyboardShortcuts} />
			<Example of={MaxHeight} />
			<Example of={Validation} />
			<ExampleState of={WysiwygPlayground} state="disabled" />
			<ExampleState of={WysiwygPlayground} state="readOnly" />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
