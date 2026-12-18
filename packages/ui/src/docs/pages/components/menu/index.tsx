import api from 'virtual:docs/api/components/menu'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Capped from './capped.tsx'
import CheckableItems from './checkable-items.tsx'
import Controlled from './controlled.tsx'
import DisabledItem from './disabled-item.tsx'
import IconsAndShortcuts from './icons-and-shortcuts.tsx'
import KeepOpen from './keep-open.tsx'
import MenuPlayground from './playground.tsx'
import RightClick from './right-click.tsx'
import Sections from './sections.tsx'
import Submenus from './submenus.tsx'
import TitleAndDescription from './title-and-description.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function MenuPage() {
	return (
		<>
			<ExamplePlayground of={MenuPlayground} api={api} omit={['placement', 'capped']} />
			<Example of={IconsAndShortcuts} />
			<Example of={Sections} />
			<Example of={WithDescriptions} />
			<Example of={Submenus} />
			<Example of={TitleAndDescription} />
			<Example of={KeepOpen} />
			<Example of={CheckableItems} />
			<Example of={RightClick} />
			<Example of={Capped} />
			<ExampleControlled of={Controlled} />
			<Example of={DisabledItem} />
			<ApiTable api={api} />
		</>
	)
}
