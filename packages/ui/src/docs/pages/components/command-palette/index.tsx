import api from 'virtual:docs/api/components/command-palette'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import CustomFooter from './custom-footer.tsx'
import DisabledItem from './disabled-item.tsx'
import KeyboardShortcut from './keyboard-shortcut.tsx'
import CommandPalettePlayground from './playground.tsx'
import Virtualized from './virtualized.tsx'
import WithActions from './with-actions.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function CommandPalettePage() {
	return (
		<>
			<ExamplePlayground of={CommandPalettePlayground} api={api} omit={['open']} />
			<Example of={KeyboardShortcut} />
			<Example of={WithActions} />
			<Example of={WithDescriptions} />
			<Example of={CustomFooter} />
			<Example of={Virtualized} />
			<ExampleControlled of={Controlled} />
			<Example of={DisabledItem} />
			<ApiTable api={api} />
		</>
	)
}
