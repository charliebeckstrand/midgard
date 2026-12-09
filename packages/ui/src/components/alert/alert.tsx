import type { ComponentProps, ReactElement, ReactNode, RefObject } from 'react'
import type { AlertVariants } from '../../recipes/kata/alert'
import { AlertFrame } from './alert-frame'
import type { AlertSeverity } from './alert-severity'
import { isPolite } from './alert-severity'
import { AlertState } from './alert-state'

/**
 * Props for {@link Alert}; merges recipe variants with severity, content slots, and controlled/uncontrolled open state.
 * The root `<div>` takes the rest. The alert gives `title` and `color` a meaning of its own.
 */
export type AlertProps = Omit<AlertVariants, 'color'> &
	Omit<ComponentProps<'div'>, 'title' | 'color'> & {
		/**
		 * The palette color of the alert. It replaces the color of the `severity`.
		 *
		 * @defaultValue `'zinc'`, or the color of the `severity`: blue, green, amber, or red.
		 */
		color?: AlertVariants['color']
		/**
		 * Semantic kind: drives the default color, an icon, and the ARIA role
		 * (`'alert'` for warning/error, `'status'` for info/success). The icon shows
		 * only when the alert has a `title`. An explicit `color` replaces the color
		 * of the severity. Use `color` alone to render a colored alert with no
		 * semantic meaning.
		 *
		 * @defaultValue No severity: the color is zinc, with no icon and no ARIA role.
		 */
		severity?: AlertSeverity
		/**
		 * Icon at the start. It replaces the icon of `severity`, and shows with or
		 * without a `title`. `false` removes the icon of `severity` and keeps its
		 * color and ARIA role.
		 */
		icon?: ReactElement | false
		/** The heading of the alert, in the larger, semibold text. A severity icon shows only with a title. */
		title?: ReactNode
		/** The text under the title, in a tight line height. */
		description?: ReactNode
		/**
		 * Controls under the text. A button in them with no `variant` or `color`
		 * takes the soft variant in the color of the alert, and a solid alert gives
		 * it the plain variant in the text color. A solid or a soft button in a solid
		 * alert takes the color of the recipe, as the text color paints no fill. The
		 * defaults stop at a portal, such as a dialog that an action opens.
		 */
		actions?: ReactNode
		/**
		 * Shows a close button that closes the alert.
		 * @defaultValue false
		 */
		closable?: boolean
		/** Initial open state when uncontrolled. @defaultValue true */
		defaultOpen?: boolean
		/**
		 * Controlled open state. A controlled alert stays open until `open` changes,
		 * so pass `onOpenChange` with it to let the close button close the alert.
		 *
		 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
		 */
		open?: boolean
		/** Fires when the open state changes. */
		onOpenChange?: (open: boolean) => void
		/**
		 * Announces an `info` or `success` alert that mounts open, as the alert
		 * announces one that opens later.
		 *
		 * @remarks
		 * Set it on an alert that a user action renders, such as
		 * `{saved && <Alert severity="success" announceOnMount />}`. Without it, an
		 * alert that mounts open stays silent, because it can be part of the page
		 * as it loads. A `warning` or `error` alert announces on insertion, so the
		 * prop has no effect there.
		 *
		 * @defaultValue false
		 */
		announceOnMount?: boolean
		/**
		 * When the close button closes the alert, the focus moves to this
		 * element instead of letting it fall to the document body (WCAG 2.4.3).
		 * Opt-in; focus is untouched when unset. Point it at the control that
		 * surfaced the alert.
		 *
		 * @remarks
		 * Focus moves only when the alert closes. A controlled alert that stays
		 * open after the press keeps focus on its close button.
		 */
		returnFocusTo?: RefObject<HTMLElement | null>
		/** The body of the alert, under the description. The alert wraps it in an `AlertBody`. */
		children?: ReactNode
		/** Root slot identifier. Wrappers override it to stamp their own name. */
		'data-slot'?: string
	}

/**
 * A message bar whose severity sets its color, its icon, and its ARIA role. It
 * takes its content through `title`, `description`, `actions`, and `children`,
 * and runs controlled or uncontrolled via `open`/`defaultOpen`. A `closable`
 * close button can return focus to `returnFocusTo` when it closes the alert.
 *
 * @remarks
 * The content is props here, and not the compound children §3.6 prefers
 * elsewhere, which is a deliberate reversal. Toast renders an Alert from a
 * queue entry (data, with no children to compose), so the prop form is the
 * one both paths can use. There used to be a slot trio beside it, reconciled
 * by sniffing each child's `displayName`. That is the cost the second channel
 * carried, and it is gone with the slots.
 *
 * The padding, the text, the title, and the icon take the step of the nearest
 * density scope. At `md` the alert is `p-4` with a `text-lg` title.
 *
 * A static frame. An alert that is `closable`, controlled through `open`, or
 * polite with `announceOnMount` renders through a client tier, which holds the
 * open state. Any other alert renders on the server.
 *
 * Polite severities (`info`/`success`, `role="status"`) are re-announced through the persistent announcer when they open after the mount.
 * With `announceOnMount`, the announcer also takes an alert that mounts open.
 * Screen readers can miss a live region inserted together with its text (WCAG
 * 4.1.3). `warning`/`error` use `role="alert"` and announce on insertion.
 */
export function Alert(props: AlertProps) {
	const {
		closable,
		defaultOpen = true,
		open,
		onOpenChange,
		announceOnMount,
		returnFocusTo,
		...frame
	} = props

	// An alert that can close, or that its caller opens and closes, holds an
	// open state. A polite alert that announces at mount reads the announcer.
	// Each needs the client tier.
	const changesOpen = closable === true || open !== undefined

	const announcesAtMount = announceOnMount === true && isPolite(frame.severity)

	if (changesOpen || announcesAtMount) return <AlertState {...props} />

	// The open state never changes here, so `onOpenChange` never fires and no
	// close moves the focus.
	return defaultOpen ? <AlertFrame {...frame} /> : null
}
