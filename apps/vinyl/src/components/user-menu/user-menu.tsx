'use client'

import { useMutation } from '@tanstack/react-query'
import { CircleUserRound, LogIn, LogOut, Settings2 } from 'lucide-react'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import {
	Menu,
	MenuContent,
	MenuDescription,
	MenuItem,
	MenuLabel,
	MenuText,
	MenuTrigger,
} from 'ui/menu'
import { signOut } from '../../api/session-api'

/** Props for {@link UserMenu}. */
export type UserMenuProps = {
	/** The name of the signed-in user on Discogs, or none on a shared page that a visitor reads. */
	username?: string
	/** Opens the settings. */
	onSettings: () => void
}

/** Ends the session, with the name of its account. A full page load follows, so that no data of the user stays in the query cache. */
function SignOutItem({ username }: { username: string }) {
	const { mutate } = useMutation({
		mutationFn: signOut,
		onSuccess: () => window.location.replace('/login'),
	})

	return (
		<MenuItem onAction={() => mutate()}>
			<Icon icon={<LogOut />} />
			<MenuText>
				<MenuLabel>Sign out</MenuLabel>
				<MenuDescription>
					<span className="truncate">{username}</span>
				</MenuDescription>
			</MenuText>
		</MenuItem>
	)
}

/** The menu of the signed-in user: the settings, and the sign-out. A visitor has the settings and the sign-in. */
export function UserMenu({ username, onSettings }: UserMenuProps) {
	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<IconButton variant="flush" icon={CircleUserRound} aria-label="Account" />
			</MenuTrigger>

			<MenuContent>
				<MenuItem onAction={onSettings}>
					<Icon icon={<Settings2 />} />
					<MenuLabel>Settings</MenuLabel>
				</MenuItem>

				{username ? (
					<SignOutItem username={username} />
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
