import api from 'virtual:docs/api/components/tag-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import MaxTags from './max-tags.tsx'
import TagInputPlayground from './playground.tsx'
import RejectedTags from './rejected-tags.tsx'
import Validation from './validation.tsx'
import Wrap from './wrap.tsx'

export default function TagInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={TagInputPlayground} api={api} values={{ clearable: [false, true] }} />
			<Example of={Wrap} />
			<Example of={MaxTags} />
			<Example of={RejectedTags} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={TagInputPlayground} state="disabled" />
			<ExampleState of={TagInputPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
