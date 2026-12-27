import { ListFilter } from 'lucide-react'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import {
	Dialog,
	DialogBody,
	DialogHeader,
	DialogPanel,
	DialogTitle,
} from '../../../components/dialog'
import {
	Drawer,
	DrawerBody,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from '../../../components/drawer'
import { IconButton } from '../../../components/icon-button'
import { Sheet, SheetBody, SheetHeader, SheetPanel, SheetTitle } from '../../../components/sheet'
import { DensityProvider, densityLevels } from '../../../providers/density'
import { Flex } from '../../../structure/flex'
import { getSlot, renderUI, screen } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { settledRect } from '../helpers/sample'

/**
 * The X close of a panel is in line with an icon button at the end of the body.
 * The X is `bare` and the icon button is `plain`, so their boxes have different
 * sizes. The margin of the X (`dan.space.panel.close`) is half of the difference.
 */

const levels = densityLevels.map(({ value }) => value)

const TOOLBAR = (
	<Flex justify="end">
		<IconButton variant="plain" icon={ListFilter} aria-label="Filter" />
	</Flex>
)

const PANELS: { slot: string; panel: ReactElement }[] = [
	{
		slot: 'dialog',
		panel: (
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel footer={false}>
					<DialogHeader closable>
						<DialogTitle>Places</DialogTitle>
					</DialogHeader>
					<DialogBody>{TOOLBAR}</DialogBody>
				</DialogPanel>
			</Dialog>
		),
	},
	{
		slot: 'drawer',
		panel: (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel footer={false}>
					<DrawerHeader closable>
						<DrawerTitle>Places</DrawerTitle>
					</DrawerHeader>
					<DrawerBody>{TOOLBAR}</DrawerBody>
				</DrawerPanel>
			</Drawer>
		),
	},
	{
		slot: 'sheet',
		panel: (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel footer={false}>
					<SheetHeader closable>
						<SheetTitle>Places</SheetTitle>
					</SheetHeader>
					<SheetBody>{TOOLBAR}</SheetBody>
				</SheetPanel>
			</Sheet>
		),
	},
]

/** The center of the icon of the button with `name`, on the inline axis. */
function iconCenter(name: string): number {
	const icon = getSlot(screen.getByRole('button', { name }), 'icon')

	return getCenter(icon.getBoundingClientRect()).x
}

describe.each(PANELS)('the X close of a $slot (real browser)', ({ slot, panel }) => {
	it.each(levels)(
		'is in line with an icon button in the body at the %s density',
		async (density) => {
			renderUI(<DensityProvider density={density}>{panel}</DensityProvider>)

			await settledRect(getSlot(document.body, slot))

			expect(iconCenter('Close')).toBeNear(iconCenter('Filter'), HALF_PIXEL)
		},
	)
})
