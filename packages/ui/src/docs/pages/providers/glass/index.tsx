import api from 'virtual:docs/api/providers/glass'
import { ApiTable, Example } from '../../../kit/index.ts'
import ContextMenuGlass from './context-menu.tsx'
import FormControls from './form-controls.tsx'
import Menus from './menus.tsx'
import PopoverGlass from './popover.tsx'
import TooltipGlass from './tooltip.tsx'

export default function GlassProviderPage() {
	return (
		<>
			<Example of={FormControls} box="column" />
			<Example of={Menus} />
			<Example of={ContextMenuGlass} />
			<Example of={PopoverGlass} />
			<Example of={TooltipGlass} />
			<ApiTable api={api} />
		</>
	)
}
