'use client'

import { Ban } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '../../components/badge'
import { Button } from '../../components/button'
import { Icon } from '../../components/icon'
import {
	Menu,
	MenuContent,
	MenuItem,
	MenuLabel,
	MenuSeparator,
	MenuTrigger,
} from '../../components/menu'
import type { PaletteColor } from '../../core/recipe/colors'
import { colors, extendedColors } from '../../core/recipe/colors'
import { useIntl } from '../../primitives/intl/context'
import { gridMessages } from './engine/grid-messages'

/** The palette presets offered by the color Menu: standard palette then extended. @internal */
const COLOR_OPTIONS: PaletteColor[] = [...colors, ...extendedColors]

/** Props for {@link GridManagerColorMenu}. @internal */
type GridManagerColorMenuProps = {
	/** The owning group's display label, naming the menu and its trigger. */
	label: string
	/** The group's current color; `undefined` offers no clear item. */
	color: PaletteColor | undefined
	/** Colors already claimed by sibling groups, offered disabled; omit to offer all. */
	usedColors?: Set<PaletteColor>
	/** Sets the group's color, or clears it with `undefined`. */
	onRecolor: (color: PaletteColor | undefined) => void
}

/**
 * A manager group's color Menu: a "None" item to clear (offered only once a
 * color is set) plus a Badge-swatch per color of the standard palette, then of
 * the extended palette. Shared by the column
 * group manager (which disables colors sibling groups already claim) and the
 * row manager.
 *
 * @internal
 */
export function GridManagerColorMenu({
	label,
	color,
	usedColors,
	onRecolor,
}: GridManagerColorMenuProps): ReactNode {
	const intl = useIntl()

	const colorName = (option: PaletteColor) =>
		intl.formatMessage(gridMessages.paletteColor, { color: option })

	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				{/* The name starts with the visible text, so a voice user can say what
				    they see (WCAG 2.5.3). */}
				<Button
					type="button"
					color={color}
					variant="soft"
					aria-label={
						color
							? intl.formatMessage(gridMessages.colorOf, { color: colorName(color), group: label })
							: intl.formatMessage(gridMessages.colorFor, { group: label })
					}
				>
					{color ? colorName(color) : intl.formatMessage(gridMessages.color)}
				</Button>
			</MenuTrigger>
			<MenuContent>
				{/* Clear the color: offered only once the group has one to clear. */}
				{color !== undefined && (
					<MenuItem onAction={() => onRecolor(undefined)}>
						<Icon icon={Ban} />
						<MenuLabel>{intl.formatMessage(gridMessages.noColor)}</MenuLabel>
					</MenuItem>
				)}
				{color !== undefined && <MenuSeparator />}
				{COLOR_OPTIONS.map((option) => (
					<MenuItem
						key={option}
						onAction={() => onRecolor(option)}
						disabled={usedColors?.has(option)}
					>
						<Badge color={option} variant="soft">
							{colorName(option)}
						</Badge>
					</MenuItem>
				))}
			</MenuContent>
		</Menu>
	)
}
