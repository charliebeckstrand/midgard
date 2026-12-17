import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from 'ui/menu'

export default function CheckableItems() {
	const [toolbar, setToolbar] = useState(true)

	const [ruler, setRuler] = useState(false)

	const [grid, setGrid] = useState(true)

	return (
		<Menu placement="bottom-start">
			<MenuTrigger>
				<Button variant="outline" suffix={<Icon icon={<ChevronDown />} />}>
					View
				</Button>
			</MenuTrigger>
			<MenuContent>
				<MenuItem checked={toolbar} closeOnAction={false} onAction={() => setToolbar(!toolbar)}>
					<MenuLabel>Toolbar</MenuLabel>
				</MenuItem>
				<MenuItem checked={ruler} closeOnAction={false} onAction={() => setRuler(!ruler)}>
					<MenuLabel>Ruler</MenuLabel>
				</MenuItem>
				<MenuItem checked={grid} closeOnAction={false} onAction={() => setGrid(!grid)}>
					<MenuLabel>Grid</MenuLabel>
				</MenuItem>
			</MenuContent>
		</Menu>
	)
}
