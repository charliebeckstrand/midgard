'use client'

import { Settings2 } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { useState } from 'react'
import type { ButtonProps } from '../../components/button'
import { IconButton } from '../../components/icon-button'
import type { TabContentsProps } from '../../components/tabs'
import { useFail } from '../../hooks/use-fail'
import { useIntentLoad } from '../../hooks/use-intent-load'
import { useIntl } from '../../primitives/intl/context'
import { TriggerElement } from '../../primitives/trigger/trigger-element'
import { appearanceMessages } from './appearance-messages'

/**
 * Loads the module of the dialog, which carries the dialog and the listboxes. A
 * page loads it in idle time after the hydration. Thus the page does not load
 * the dialog before it hydrates, and the first press does not wait for it.
 * @internal
 */
const loadDialog = () => import('./appearance-settings-dialog')

/** One tab of the settings of an app in {@link AppearanceSettings}. */
export type AppearanceSettingsTab = {
	/** The label of the tab in the segment, such as "Game". */
	label: string
	/** The fields of the tab. */
	children: ReactNode
}

/**
 * Props for {@link AppearanceSettings}: the fill style of the button, or a
 * trigger in its place. Also more fields for the dialog, tabs of fields, and the
 * switch of the tabs.
 */
export type AppearanceSettingsProps = {
	/**
	 * The fill style of the settings button. Set `'plain'` to match the plain
	 * icon buttons next to it, such as the menu of the app.
	 *
	 * @defaultValue 'bare'
	 */
	variant?: ButtonProps['variant']
	/**
	 * The element that opens the dialog, in place of the settings button. An
	 * example is a `SidebarItem` with a label. The component clones it with the
	 * handlers that load and open the dialog, and the handlers of the element run
	 * first. The element gives its own name, and `variant` has no effect.
	 */
	trigger?: ReactElement
	/**
	 * More fields for the dialog, such as the settings of one app. They go below
	 * the pickers of the dialog, in the same stack. Their floating panels portal
	 * into the dialog, as the panels of the pickers do.
	 */
	children?: ReactNode
	/**
	 * Tabs of fields after the tabs of the dialog. A `Segment` at the top of
	 * the dialog switches the tabs. The first tab is "UI", with the pickers and
	 * `children`, and the second is "Mark", with the Mark motion picker, when
	 * the app allows two or more Mark motion modes. Each tab of the list
	 * follows them, in its order. The floating panels of each tab portal into
	 * the dialog.
	 */
	tabs?: readonly AppearanceSettingsTab[]
	/**
	 * The switch of the tabs, as the `animate` of `TabContents`: `'slide'`,
	 * `'fade'`, or `false` for no animation.
	 *
	 * @defaultValue 'slide'
	 */
	animate?: TabContentsProps['animate']
}

/**
 * Settings icon button that opens a dialog with the appearance, surfaces,
 * density, motion, and Focus pickers of the nearest {@link AppearanceProvider}. A
 * selection applies immediately and persists. Put it in the header or the
 * navbar of the app. The Surfaces picker (Glass or Solid) sets the surface of
 * each Dialog, Drawer, and Sheet panel, the dialog itself included.
 *
 * The dialog has no Sidebar picker of its own. Inside a `SidebarLayout`, give
 * {@link AppearanceSidebarField} as a child or in one of `tabs`, so that the app
 * sets its position among the other fields.
 *
 * The dialog has no Language picker of its own. Under a `LocaleProvider` that
 * has `locales`, give {@link AppearanceLanguageField} as a child.
 *
 * The dialog has no Direction picker of its own. To let a reader lay out the
 * app right to left, such as to check a page, give
 * {@link AppearanceDirectionField} as a child.
 *
 * The button is `bare` by default. `variant` sets another fill style, and
 * `trigger` gives another element in its place, such as a `SidebarItem`.
 *
 * A segment at the top of the dialog switches between the "UI" tab of the
 * pickers, the "Mark" tab of the Mark motion picker, and each tab of `tabs`.
 * The Mark motion picker offers only the modes that the `animate` of `mark`
 * allows. When it allows one mode, the dialog has no "Mark" tab. A dialog with
 * one tab has no segment.
 * The dialog opens on the "UI" tab. `animate` sets how the panels switch: a
 * slide by default, a fade, or no animation. The dialog takes the height of the active tab,
 * and its body scrolls only when the screen has no more room for it.
 *
 * @remarks The dialog module loads in idle time after the hydration. The
 * dialog then renders closed, so the first open is the same as a later open. A
 * pointer on the button or a focus on it starts the load sooner. A press before
 * the load opens the dialog when the module arrives. The button does not
 * change, so the dialog gives the focus back to it when it closes. When the
 * load of a press fails, the error throws in the next render, so the nearest
 * error boundary shows it.
 */
export function AppearanceSettings({
	variant = 'bare',
	trigger,
	children,
	tabs,
	animate = 'slide',
}: AppearanceSettingsProps) {
	const [open, setOpen] = useState(false)

	const fail = useFail()

	const { module: dialog, request, preload } = useIntentLoad(loadDialog)

	const intl = useIntl()

	const show = () => request(() => setOpen(true), fail)

	const handlers = {
		onPointerEnter: preload,
		onPointerDown: preload,
		onFocus: preload,
		onClick: show,
	}

	return (
		<>
			{trigger ? (
				<TriggerElement
					as="button"
					slot="appearance-settings-trigger"
					props={handlers}
					own={() => ({})}
				>
					{trigger}
				</TriggerElement>
			) : (
				<IconButton
					variant={variant}
					aria-label={intl.formatMessage(appearanceMessages.settings)}
					icon={Settings2}
					{...handlers}
				/>
			)}
			{dialog && (
				<dialog.AppearanceSettingsDialog
					open={open}
					onOpenChange={setOpen}
					tabs={tabs}
					animate={animate}
				>
					{children}
				</dialog.AppearanceSettingsDialog>
			)}
		</>
	)
}
