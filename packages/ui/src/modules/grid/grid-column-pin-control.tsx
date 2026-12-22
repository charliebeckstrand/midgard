'use client'

import { EllipsisVertical, Pin } from 'lucide-react'
import { Icon } from '../../components/icon'
import { IconButton } from '../../components/icon-button'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '../../components/menu'
import { useDirectionScope } from '../../primitives/direction/context'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/grid-column-manager'
import { columnLabel } from './engine/grid-column/label'
import { gridMessages } from './engine/grid-messages'
import type { PinSide } from './engine/grid-pin/overrides'
import { pinMenuChoices } from './engine/grid-pin/overrides'
import type { PinColumn } from './grid-context-menu-utilities'
import { pinChoiceIcon } from './grid-context-menu-utilities'
import type { GridColumnManagerItem } from './types'

/** Props for {@link GridColumnPinControl}. @internal */
type GridColumnPinControlProps = {
	item: GridColumnManagerItem
	/** The column's current frozen edge, or `undefined` when it scrolls. */
	side: PinSide | undefined
	onPinChange: PinColumn
	className?: string
	/** Dropdown placement: `bottom-start` for the leading (frozen) slot, `bottom-end` for the trailing (scrolling) one. */
	placement: 'bottom-start' | 'bottom-end'
}

/**
 * Per-column pin control: a menu button opening a menu that freezes the column
 * to an edge or releases it. A scrolling column offers Pin left / Pin right; a
 * frozen one offers the opposite edge and Unpin, as the pin items of the header
 * context menu do. The flat list and the group editor of the manager share it.
 * The trigger shows an overflow glyph while the column scrolls
 * and switches to a pin glyph once it's frozen.
 *
 * @internal
 */
export function GridColumnPinControl({
	item,
	side,
	onPinChange,
	className,
	placement,
}: GridColumnPinControlProps) {
	// The pin labels and their arrows name the physical edge. The dialog of the
	// grid gives the direction of the grid as its direction scope.
	const rtl = useDirectionScope() === 'rtl'

	const intl = useIntl()

	return (
		<Menu placement={placement} className={className}>
			<MenuTrigger>
				<IconButton
					variant="flush"
					className={k().pin}
					aria-label={intl.formatMessage(gridMessages.pinColumn, { column: columnLabel(item) })}
					icon={side ? <Glyph icon={Pin} /> : <Glyph icon={EllipsisVertical} />}
				/>
			</MenuTrigger>
			<MenuContent>
				{pinMenuChoices(intl, side, rtl).map((choice) => (
					<MenuItem key={choice.key} onAction={() => onPinChange(item.id, choice.target)}>
						<Icon icon={pinChoiceIcon(choice.target, rtl)} />
						<MenuLabel>{choice.label}</MenuLabel>
					</MenuItem>
				))}
			</MenuContent>
		</Menu>
	)
}
