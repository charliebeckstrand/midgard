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
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { settledRect } from '../helpers/sample'

/**
 * The icon of the X close of a panel ends at the end edge of the content. The
 * icon of a `flush` icon button in the body ends there too, so the two are in
 * line. The body clips what it paints past its room, so the button must fit in it.
 */

const levels = densityLevels.map(({ value }) => value)

const TOOLBAR = (
	<>
		<div data-testid="picture" className="h-10 w-full" />
		<Flex justify="end">
			<IconButton variant="flush" icon={ListFilter} aria-label="Filter" />
		</Flex>
	</>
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

/** The end edge of the icon of the button with `name`. */
function iconEnd(name: string): number {
	return getSlot(screen.getByRole('button', { name }), 'icon').getBoundingClientRect().right
}

describe.each(PANELS)('the X close of a $slot (real browser)', ({ slot, panel }) => {
	it.each(levels)(
		'ends at the edge of the content, in line with an icon button, at the %s density',
		async (density) => {
			renderUI(<DensityProvider density={density}>{panel}</DensityProvider>)

			await settledRect(getSlot(document.body, slot))

			const edge = screen.getByTestId('picture').getBoundingClientRect().right

			expect(iconEnd('Close')).toBeNear(edge, HALF_PIXEL)

			expect(iconEnd('Filter')).toBeNear(edge, HALF_PIXEL)

			const body = getSlot(document.body, `${slot}-body`).getBoundingClientRect()

			const button = screen.getByRole('button', { name: 'Filter' }).getBoundingClientRect()

			expect(button.right).toBeLessThanOrEqual(body.right)
		},
	)
})
