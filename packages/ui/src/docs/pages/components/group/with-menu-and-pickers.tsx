import { ChevronDown } from 'lucide-react'
import { Button } from 'ui/button'
import { DatePicker } from 'ui/date-picker'
import { Group } from 'ui/group'
import { Icon } from 'ui/icon'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from 'ui/menu'
import { Stack } from 'ui/structure/stack'

export default function WithMenuAndPickers() {
	return (
		<Stack gap="lg">
			<Group>
				<Button variant="outline">Save</Button>
				<Menu placement="bottom-end">
					<MenuTrigger>
						<Button variant="outline" aria-label="More save options">
							<Icon icon={<ChevronDown />} />
						</Button>
					</MenuTrigger>
					<MenuContent>
						<MenuItem>
							<MenuLabel>Save as draft</MenuLabel>
						</MenuItem>
						<MenuItem>
							<MenuLabel>Save a copy</MenuLabel>
						</MenuItem>
					</MenuContent>
				</Menu>
			</Group>
			<Group>
				<Listbox aria-label="Status" defaultValue="Open" displayValue={(status: string) => status}>
					<ListboxOption value="Open">
						<ListboxLabel>Open</ListboxLabel>
					</ListboxOption>
					<ListboxOption value="Closed">
						<ListboxLabel>Closed</ListboxLabel>
					</ListboxOption>
				</Listbox>
				<DatePicker aria-label="Due date" />
				<Button variant="outline">Apply</Button>
			</Group>
		</Stack>
	)
}
