'use client'

import { CircleUserRound, Luggage, MapPinned, Plus, Settings2 } from 'lucide-react'
import { AccountMenuItem, SignOutMenuItem, VerifyEmailMenuItem } from 'shared/auth'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from 'ui/menu'
import { useIntl } from 'ui/primitives/intl'
import { AppearanceSettings } from 'ui/providers/appearance'
import type { FormatNumber } from '../../types'
import type { UserMenuProps } from './user-menu'

/** The words of a list item, with its count in the locale of `format` where there is one. */
function counted(label: string, count: number | undefined, format: FormatNumber): string {
	return count === undefined ? label : `${label} (${format(count)})`
}

/** Props for {@link UserMenuPanel}: the menu, and the input that opened it. */
export type UserMenuPanelProps = UserMenuProps & {
	/** A key press opened the menu, so the focus goes to its first row. */
	byKey: boolean
}

/**
 * The menu of the signed-in user, in three groups: the places, the trips, and
 * the account. Each record group adds one record and opens its list, and a
 * list item shows only once there is a record to list. A user whose email is
 * not verified can also send a verification link, because records can't be
 * changed until it is. The account item shows the email of the user.
 *
 * @remarks The verification, account, and sign-out items are
 * `VerifyEmailMenuItem`, `AccountMenuItem`, and `SignOutMenuItem` from
 * `shared/auth`.
 *
 * `UserMenu` loads this module in idle time, and renders the menu open in
 * place of its button on the first press.
 */
export function UserMenuPanel(props: UserMenuPanelProps) {
	return <AppearanceSettings trigger={<MenuControls {...props} />} />
}

/** The settings dialog stays mounted when the menu closes. */
function MenuControls({
	user,
	count,
	onAdd,
	onList,
	tripCount,
	onAddTrip,
	onListTrips,
	byKey,
	onClick,
}: UserMenuPanelProps & { onClick?: () => void }) {
	const intl = useIntl()

	// The menu mounts open, after the press on the button of `UserMenu`, so it
	// cannot see that press. `'key'` tells it that a key pressed the button.
	return (
		<Menu placement="bottom-end" defaultOpen={byKey ? 'key' : true}>
			<MenuTrigger>
				<Button variant="flush" aria-label="Menu">
					<Icon icon={<CircleUserRound />} />
				</Button>
			</MenuTrigger>

			<MenuContent>
				<MenuItem onAction={onAdd}>
					<Icon icon={<Plus />} />
					<MenuLabel>Add place</MenuLabel>
				</MenuItem>

				{onList === undefined ? null : (
					<MenuItem onAction={onList}>
						<Icon icon={<MapPinned />} />
						<MenuLabel>{counted('My places', count, intl.formatNumber)}</MenuLabel>
					</MenuItem>
				)}

				<MenuSeparator />

				<MenuItem onAction={onAddTrip}>
					<Icon icon={<Plus />} />
					<MenuLabel>Add trip</MenuLabel>
				</MenuItem>

				{onListTrips === undefined ? null : (
					<MenuItem onAction={onListTrips}>
						<Icon icon={<Luggage />} />
						<MenuLabel>{counted('My trips', tripCount, intl.formatNumber)}</MenuLabel>
					</MenuItem>
				)}

				<MenuSeparator />

				<VerifyEmailMenuItem user={user} />

				<AccountMenuItem user={user} />

				<MenuItem onAction={onClick}>
					<Icon icon={<Settings2 />} />
					<MenuLabel>Settings</MenuLabel>
				</MenuItem>

				<SignOutMenuItem />
			</MenuContent>
		</Menu>
	)
}
