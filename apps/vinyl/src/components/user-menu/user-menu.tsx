'use client'

import type { User } from 'auth'
import { CircleUserRound, Library, LogIn, Settings2 } from 'lucide-react'
import { AccountMenuItem, SignOutMenuItem, VerifyEmailMenuItem } from 'shared/auth'
import { useMediaQuery } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from 'ui/menu'
import { useSharedId } from '../../hooks/use-shared-id'

/** Props for {@link UserMenu}. */
export type UserMenuProps = {
	/** The signed-in user, or none on a shared page that a visitor reads. */
	user?: User
	/** Opens the settings. */
	onSettings: () => void
	className?: string
}

/** The row that opens the settings. A wide screen has a button for them in the header, and so no row. */
function SettingsItem({ onSettings }: Pick<UserMenuProps, 'onSettings'>) {
	const isWide = useMediaQuery('(min-width: 40rem)')

	if (isWide) return null

	return (
		<MenuItem onAction={onSettings}>
			<Icon icon={<Settings2 />} />
			<MenuLabel>Settings</MenuLabel>
		</MenuItem>
	)
}

/**
 * The menu of the signed-in user: send a verification link when the email is
 * not verified, open the account page, and sign out. On a phone, it also opens the
 * settings. On a shared page, it also leads to the collection of the user, and
 * a visitor has only the settings and the sign-in.
 *
 * @remarks The items are `VerifyEmailMenuItem`, `AccountMenuItem`, and
 * `SignOutMenuItem` from `shared/auth`.
 */
export function UserMenu({ user, onSettings, className }: UserMenuProps) {
	const isShared = useSharedId() !== undefined

	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<IconButton
					variant="flush"
					icon={CircleUserRound}
					aria-label="Account"
					className={className}
				/>
			</MenuTrigger>

			<MenuContent>
				{user && isShared && (
					<MenuItem href="/">
						<Icon icon={<Library />} />
						<MenuLabel>Your collection</MenuLabel>
					</MenuItem>
				)}

				<SettingsItem onSettings={onSettings} />

				{user ? (
					<>
						<VerifyEmailMenuItem user={user} />

						<AccountMenuItem user={user} />

						<SignOutMenuItem />
					</>
				) : (
					<MenuItem href="/login">
						<Icon icon={<LogIn />} />
						<MenuLabel>Sign in</MenuLabel>
					</MenuItem>
				)}
			</MenuContent>
		</Menu>
	)
}
