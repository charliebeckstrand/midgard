'use client'

import type { User } from 'auth'
import { Button } from 'ui/button'
import { AppearanceSettings } from 'ui/providers/appearance'
import { Stack } from 'ui/structure/stack'
import { CoverSizeField, PictureField, ViewField } from '../collection-settings'
import { UserMenu } from '../user-menu'

/** The tab of the settings of the app, after the "UI" tab of the appearance pickers. */
const TABS = [
	{
		label: 'Collection',
		children: (
			<Stack gap="lg">
				<ViewField />

				<PictureField />

				<CoverSizeField />
			</Stack>
		),
	},
]

/** What `AppearanceSettings` gives its trigger, to open the dialog. The dialog loads in idle time. */
type SettingsPress = { onClick?: () => void }

/** Props for {@link HeaderEnd}. */
export type HeaderEndProps = {
	/** The signed-in user, or none on a shared page that a visitor reads. */
	user?: User
}

/** The menu that opens the settings, and the way in. On a phone, only the menu has the way in, so the title has room. */
function EndControls({ user, onClick }: HeaderEndProps & SettingsPress) {
	return (
		<>
			{!user && (
				<Button variant="soft" size="sm" href="/login" className="max-sm:hidden">
					Sign in
				</Button>
			)}

			<UserMenu user={user} onSettings={() => onClick?.()} />
		</>
	)
}

/** The menu of the user, which opens the settings. A visitor also has a link to the sign-in before it. */
export function HeaderEnd({ user }: HeaderEndProps) {
	return <AppearanceSettings tabs={TABS} trigger={<EndControls user={user} />} />
}
