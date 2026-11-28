import api from 'virtual:docs/api/components/tag-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import MaxTags from './max-tags.tsx'
import TagInputPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Validation from './validation.tsx'
import Wrap from './wrap.tsx'

export default function TagInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={TagInputPlayground} api={api} />
			<Example of={Wrap} />
			<Example of={MaxTags} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
