'use client'

import { ChevronsUpDown } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Field, Label } from '../../components/fieldset'
import { Icon } from '../../components/icon'
import { Kbd } from '../../components/kbd'
import { cn } from '../../core/cn'
import { useSidebarLayoutPlacement } from '../../layouts/sidebar/context'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/offcanvas'
import { Flex } from '../../structure/flex'
import { isApplePlatform } from '../../utilities/apple-platform'
import { appearanceMessages } from './appearance-messages'
import { ChoiceListbox } from './choice-listbox'
import { useAppearance } from './context'
import { sidebarModes } from './modes'

// The modifier of the sidebar shortcut: ⌘ on Apple platforms, ⌃ (Control) elsewhere.
// It follows the `$mod` rule of tinykeys, which binds the shortcut. The field
// renders only in the dialog, which renders only in the client, so the label
// never renders on the server.
function sidebarShortcut() {
	return isApplePlatform() ? '⌘B' : '⌃B'
}

// The suffix of the sidebar picker: the key of the shortcut, then the chevron
// of the listbox. A custom suffix replaces the chevron, so the suffix holds
// both. Its content is not interactive, so a mousedown on it keeps the focus on
// the trigger, as a mousedown on the default chevron does.
function SidebarSuffix() {
	return (
		<Flex align="center" gap="sm" onMouseDown={(event) => event.preventDefault()}>
			<Kbd>{sidebarShortcut()}</Kbd>
			<Icon icon={ChevronsUpDown} />
		</Flex>
	)
}

/**
 * Props for {@link AppearanceSidebarField}: the label of the picker, and the
 * props of the `div` of its field. The field holds its own label and picker,
 * so it takes no `children`.
 */
export type AppearanceSidebarFieldProps = Omit<ComponentProps<'div'>, 'children'> & {
	/**
	 * The label of the picker. Set it when the field is in a tab that already
	 * names the sidebar, such as "Variant" in a "Sidebar" tab of `tabs`.
	 *
	 * @defaultValue `'Sidebar'`, in the language of the reader.
	 */
	label?: ReactNode
}

/**
 * The Sidebar picker (Locked or Offcanvas) of {@link AppearanceSettings}, with
 * the key that toggles the sidebar: ⌘B on Apple platforms, and ⌃B (Control) on
 * others. Give it as a child of `AppearanceSettings`, or in one of its `tabs`,
 * so that the app sets its position among the other fields. `label` replaces
 * the label "Sidebar".
 *
 * @remarks The picker changes the inline sidebar of a `SidebarLayout` only. It
 * thus renders nothing outside a `SidebarLayout`, and it shows only while the
 * layout is inline.
 */
export function AppearanceSidebarField({
	label,
	className,
	...props
}: AppearanceSidebarFieldProps) {
	const { sidebar, setSidebar } = useAppearance()

	const sidebarLayout = useSidebarLayoutPlacement()

	const intl = useIntl()

	if (!sidebarLayout) return null

	const options = sidebarModes.map(({ message, value }) => ({
		value,
		label: intl.formatMessage(message),
	}))

	return (
		<Field className={cn(k({ layout: sidebarLayout }).inline.block, className)} {...props}>
			<Label>{label ?? intl.formatMessage(appearanceMessages.sidebar)}</Label>
			<ChoiceListbox
				options={options}
				value={sidebar}
				onValueChange={setSidebar}
				suffix={<SidebarSuffix />}
			/>
		</Field>
	)
}
