import { Button } from '../../../components/button'
import {
	CommandPalette,
	CommandPaletteDescription,
	CommandPaletteGroup,
	CommandPaletteHeading,
	CommandPaletteItem,
	CommandPaletteLabel,
} from '../../../components/command-palette'
import { Field, Label } from '../../../components/fieldset'
import {
	Listbox,
	ListboxDescription,
	ListboxLabel,
	ListboxOption,
} from '../../../components/listbox'
import {
	Menu,
	MenuContent,
	MenuDescription,
	MenuItem,
	MenuLabel,
	MenuSection,
	MenuTrigger,
} from '../../../components/menu'
import { noop } from '../../helpers'
import type { RovedCase } from './types'

/**
 * Roved items whose description ink lands on the item wash (#592).
 *
 * The hover/focus wash of the item group and the wash of the cursor mark on a
 * `data-active` row are the same `bg-zinc-950/5` ground, and every other corpus case renders its
 * popover at rest, so neither wash is painted where a gate can see it, which is
 * why `zinc-500` descriptions sat at 4.34:1 unnoticed.
 *
 * Each case opens declaratively: the ground under test is the wash, not the open
 * transition. One item per case, because a recipe's `description` slot carries no
 * per-item modifier: a second row would paint the identical class list on the
 * identical ground and cost another full axe pass.
 */
export const roved: readonly RovedCase[] = [
	{
		// `kata/option`: the row shared by Listbox / Select / Combobox.
		name: 'listbox option',
		element: (
			<Field key="rlb">
				<Label>Status</Label>
				<Listbox<string> open nullable displayValue={(value) => value} placeholder="Select status">
					<ListboxOption value="active">
						<ListboxLabel>Active</ListboxLabel>
						<ListboxDescription>Currently moving freight</ListboxDescription>
					</ListboxOption>
				</Listbox>
			</Field>
		),
		descriptionSlot: 'listbox-description',
		roves: 'focus',
	},
	{
		// `kata/menu`: it roves by real focus, so its focus wash is the ground.
		name: 'menu item',
		element: (
			<Menu key="rmn" defaultOpen>
				<MenuTrigger>
					<Button variant="outline">Options</Button>
				</MenuTrigger>
				<MenuContent>
					<MenuSection>
						<MenuItem>
							<MenuLabel>Edit</MenuLabel>
							<MenuDescription>Change this record</MenuDescription>
						</MenuItem>
					</MenuSection>
				</MenuContent>
			</Menu>
		),
		descriptionSlot: 'menu-description',
		roves: 'focus',
	},
	{
		// `kata/command-palette`: the same wash, on the cursor mark. The hover wash
		// of the row stacks over the mark to a stronger ground than this case
		// paints, so the `/5` measured here is the binding one.
		name: 'command palette item',
		element: (
			<CommandPalette key="rcp" open onOpenChange={noop}>
				<CommandPaletteGroup>
					<CommandPaletteHeading>Files</CommandPaletteHeading>
					<CommandPaletteItem>
						<CommandPaletteLabel>New file</CommandPaletteLabel>
						<CommandPaletteDescription>Start from an empty document</CommandPaletteDescription>
					</CommandPaletteItem>
				</CommandPaletteGroup>
			</CommandPalette>
		),
		descriptionSlot: 'command-palette-description',
		roves: 'cursor',
	},
]
