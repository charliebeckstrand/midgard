import { PanelLeft, PanelLeftDashed } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { useStoredChoice } from '../../hooks/use-stored-choice.ts'
import { SIDEBAR } from '../../providers/appearance/appearance-storage.ts'
import { useShortcutPlatformKeys } from '../kit/use-shortcut-platform.ts'

const messages = defineMessages({
	toggleSidebar: {
		id: 'docs.app.toggleSidebar',
		defaultMessage: 'Toggle sidebar',
		description:
			'The name of the button in the header that shows or hides the sidebar on a wide screen.',
	},
})

/**
 * The button in the header that shows or hides the sidebar on a wide screen.
 * It is a component of its own, so the render after hydration that gives the
 * stored mode to `aria-expanded` renders only the button, not the shell.
 */
export function SidebarToggle() {
	// `aria-expanded` is markup, so the server render and the hydration render
	// take the fallback mode.
	const [mode, setMode] = useStoredChoice(SIDEBAR, { markup: true })

	const intl = useIntl()

	// The layout binds `$mod+B` to the sidebar (`SidebarLayout`).
	const sidebarKeys = useShortcutPlatformKeys('B')

	return (
		<Button
			variant="bare"
			className="hidden lg:inline-flex"
			aria-label={intl.formatMessage(messages.toggleSidebar)}
			aria-expanded={mode === 'locked'}
			aria-keyshortcuts={sidebarKeys}
			onClick={() => setMode(mode === 'offcanvas' ? 'locked' : 'offcanvas')}
		>
			{/* The class of the root selects the icon, so the first paint shows the stored mode. */}
			<Icon icon={<PanelLeftDashed />} className="sidebar-offcanvas:hidden" />
			<Icon icon={<PanelLeft />} className="hidden sidebar-offcanvas:block" />
		</Button>
	)
}
