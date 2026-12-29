'use client'

import type { User } from 'auth'
import { Settings2 } from 'lucide-react'
import { Button } from 'ui/button'
import { IconButton } from 'ui/icon-button'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Stack } from 'ui/structure/stack'
import { CoverSizeField, WallPictureField } from '../collection-settings'
import { UserMenu } from '../user-menu'

/** The tab of the settings of the app, after the "UI" tab of the appearance pickers. */
const TABS = [
	{
		label: 'Collection',
		children: (
			<Stack gap="lg">
				<WallPictureField />

				<CoverSizeField />
			</Stack>
		),
	},
]

/** What `AppearanceSettings` gives its trigger, to load the dialog and to open it. */
type SettingsPress = {
	onPointerEnter?: () => void
	onPointerDown?: () => void
	onFocus?: () => void
	onClick?: () => void
}

/** Props for {@link HeaderEnd}. */
export type HeaderEndProps = {
	/** The signed-in user, or none on a shared page that a visitor reads. */
	user?: User
}

/** The controls that open the settings, and the way in. On a phone, the menu holds both, so the title has room. */
function EndControls({ user, onClick, ...load }: HeaderEndProps & SettingsPress) {
	return (
		<>
			<IconButton
				variant="flush"
				icon={Settings2}
				aria-label="Settings"
				onClick={onClick}
				{...load}
				className="max-sm:hidden"
			/>

			{!user && (
				<Button variant="soft" size="sm" href="/login" className="max-sm:hidden">
					Sign in
				</Button>
			)}

			<UserMenu
				user={user}
				onSettings={() => onClick?.()}
				className={user ? undefined : 'sm:hidden'}
			/>
		</>
	)
}

/**
 * The settings, and the menu of the user. A visitor has a link to the sign-in
 * in the place of the menu, but on a phone the menu holds that link.
 */
export function HeaderEnd({ user }: HeaderEndProps) {
	return <AppearanceSettings tabs={TABS} trigger={<EndControls user={user} />} />
}
