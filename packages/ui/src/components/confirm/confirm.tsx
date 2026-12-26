'use client'

import type { ReactNode } from 'react'
import { useCallback, useLayoutEffect } from 'react'
import { cn } from '../../core/cn'
import { keepFocusOnClosePress } from '../../primitives/focus/focus-press'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages, intlMessages } from '../../primitives/intl/intl-messages'
import { usePanelA11y } from '../../primitives/panel/context'
import { ScrollRegionContext } from '../../primitives/virtual/context'
import type { ButtonVariants } from '../../recipes/kata/button'
import { k as panel } from '../../recipes/kata/panel'
import { hasContent } from '../../utilities/children'
import { Button } from '../button'
import type { DialogPanelProps } from '../dialog'
import {
	Dialog,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogPanel,
	DialogTitle,
} from '../dialog'

const messages = defineMessages({
	title: {
		id: 'ui.confirm.title',
		defaultMessage: 'Are you sure?',
		description: 'The default title of a dialog that asks the reader to confirm an action.',
	},
})

/**
 * Scroll region of the `children`. With `describes`, it is also the
 * alertdialog's `aria-describedby` target.
 *
 * @remarks
 * `role="alertdialog"` requires its message referenced by `aria-describedby`.
 * In the title-plus-children form the children are that message, so the region
 * stamps the panel's `descriptionId` and registers with the a11y context. When a
 * `description` is supplied, `describes` is off, since {@link DialogDescription}
 * already registers.
 *
 * From `sm` up, the dialog panel has a height cap and no overflow of its own.
 * The region is a direct flex child of the panel, so `min-h-0` lets it shrink
 * to the cap, and it scrolls. The header stays outside the region, as the panel
 * layout recipe sets, so the header and the actions stay in view.
 *
 * The region has two layouts. With `describes`, it is a plain block, so inline
 * children flow as text. A `DialogBody` child then does not shrink, and the
 * region scrolls in its place. Without `describes`, the children are slots of
 * the panel. The region then keeps the slot rhythm of the panel, so a
 * `DialogBody` child shrinks and scrolls on its own.
 * @see {@link usePanelA11y}
 * @internal
 */
function ConfirmBody({ describes, children }: { describes: boolean; children: ReactNode }) {
	const { descriptionId, registerDescription } = usePanelA11y()

	useLayoutEffect(
		() => (describes ? registerDescription?.() : undefined),
		[describes, registerDescription],
	)

	// A long list in the body windows its rows over the body.
	return (
		<ScrollRegionContext value>
			<div
				id={describes ? descriptionId : undefined}
				data-slot="confirm-body"
				data-scroll-region
				className={cn(!describes && panel.stack, panel.scroll)}
			>
				{children}
			</div>
		</ScrollRegionContext>
	)
}

/**
 * Per-button overrides for the confirm and cancel actions.
 * @internal
 */
type ConfirmAction = {
	/**
	 * Button text.
	 * @defaultValue `'Confirm'` for the confirm action and `'Cancel'` for the cancel action, in the language of the reader.
	 */
	label?: string
	/** Button color, forwarded to {@link Button}. */
	color?: NonNullable<ButtonVariants['color']>
	/** Disables the button. */
	disabled?: boolean
	/**
	 * Puts the confirm button in its `loading` state while the action runs.
	 *
	 * @remarks
	 * Use it in place of `disabled` for an action in progress. A disabled button
	 * drops the focus that it has. A loading button stays enabled and keeps its
	 * focus. It is `aria-disabled`, and it cancels each activation, so `onConfirm`
	 * does not fire. The `cancel` action does not take this field.
	 * @defaultValue false
	 * @see {@link Button}
	 */
	loading?: boolean
}

/**
 * Props for {@link Confirm}: open-state control, message content, the two configurable
 * actions, and the {@link DialogPanel} props that pass through.
 */
export type ConfirmProps = Pick<
	DialogPanelProps,
	'width' | 'align' | 'initialFocus' | 'returnFocusTo' | 'container' | 'dismissOnBackdrop'
> & {
	/** Controlled open state. Pair it with `onOpenChange`. */
	open: boolean
	/** Fires when the open state changes. */
	onOpenChange: (open: boolean) => void
	/** Fires when the confirm action is pressed; does not close the dialog (drive `open` from your handler). */
	onConfirm: () => void
	/**
	 * Fires when the Cancel button is pressed, and only then.
	 *
	 * `onOpenChange(false)` reports every dismissal: the button, the backdrop,
	 * Escape, and the close affordance. A caller that has to tell a refusal from
	 * a walk-away reads it here instead. It runs before the dialog closes, and
	 * the close still runs.
	 */
	onCancel?: () => void
	/**
	 * Heading text, rendered as the {@link DialogTitle}. It is also the accessible
	 * name of the alertdialog.
	 *
	 * @remarks
	 * A falsy value, such as `''` or `null`, also falls back to the default, so the
	 * alertdialog always has a name.
	 * @defaultValue `'Are you sure?'`, in the language of the reader.
	 */
	title?: ReactNode
	/**
	 * Supporting copy, rendered as the {@link DialogDescription} and used as the
	 * `aria-describedby` target.
	 *
	 * @remarks
	 * A falsy value, such as `''`, `null`, or `false`, counts as absent. The
	 * `children` then register as the `aria-describedby` target.
	 */
	description?: ReactNode
	/**
	 * Message body for the title-plus-children form. Registers as the
	 * `aria-describedby` target only when `description` is absent.
	 * @see {@link ConfirmBody}
	 */
	children?: ReactNode
	/** Overrides for the confirm (primary) action. */
	confirm?: ConfirmAction
	/** Overrides for the cancel (plain) action. */
	cancel?: Omit<ConfirmAction, 'loading'>
	className?: string
}

/**
 * A dialog that asks the reader to confirm an action. It is a {@link Dialog}
 * with `role="alertdialog"`. Pairs a cancel and a confirm action whose labels,
 * colors, and disabled state are configurable. The confirm action also takes a
 * loading state, which keeps its focus.
 *
 * @remarks
 * Controlled-only: `open`/`onOpenChange` are required, and `onConfirm` leaves the dialog
 * open so the caller decides when to dismiss. `onCancel` fires for the Cancel button
 * alone, where `onOpenChange(false)` reports every dismissal. The accessible message comes from either
 * `description` (a registered {@link DialogDescription}) or, in the title-plus-children
 * form, the `children` wrapped in {@link ConfirmBody}; `description` takes precedence.
 * The children sit in a scroll region between the header and the actions. When they are
 * long, they scroll, and the header and the actions stay in view. The panel stamps
 * `data-open` while it is open.
 *
 * In a locked scope, such as a submitting form, the Cancel button stays live,
 * because it only closes. The confirm action locks, because it runs a handler of
 * the app.
 * @see {@link Dialog}
 */
export function Confirm({
	open,
	onOpenChange,
	onConfirm,
	onCancel,
	title,
	description,
	children,
	confirm,
	cancel,
	width,
	align,
	initialFocus,
	returnFocusTo,
	container,
	dismissOnBackdrop,
	className,
}: ConfirmProps) {
	const close = useCallback(() => onOpenChange(false), [onOpenChange])

	// The button's own path: report the refusal, then close as any dismissal does.
	const handleCancel = useCallback(() => {
		onCancel?.()

		close()
	}, [onCancel, close])

	// The button gives its click event to `onClick`, and `onConfirm` takes no argument.
	// Call it with none.
	const handleConfirm = useCallback(() => onConfirm(), [onConfirm])

	// One presence rule for the header and the body: a falsy value counts as
	// absent. A falsy title thus falls back to the default, and a falsy
	// description lets the children register as the message.
	const intl = useIntl()

	const heading = title || intl.formatMessage(messages.title)

	const hasDescription = hasContent(description)

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel
				data-slot="confirm"
				role="alertdialog"
				width={width}
				align={align}
				initialFocus={initialFocus}
				returnFocusTo={returnFocusTo}
				container={container}
				dismissOnBackdrop={dismissOnBackdrop}
				className={className}
			>
				<DialogHeader>
					<DialogTitle>{heading}</DialogTitle>
					{hasDescription && <DialogDescription>{description}</DialogDescription>}
				</DialogHeader>
				{hasContent(children) && <ConfirmBody describes={!hasDescription}>{children}</ConfirmBody>}
				<DialogFooter>
					<Button
						// Cancel only closes, so a locked scope, such as a submitting form,
						// leaves it live. The confirm action runs an app handler, so it
						// locks.
						lockable={false}
						type="button"
						variant="plain"
						color={cancel?.color}
						disabled={cancel?.disabled}
						onClick={handleCancel}
						onMouseDown={keepFocusOnClosePress}
					>
						{cancel?.label ?? intl.formatMessage(intlMessages.cancel)}
					</Button>
					<Button
						type="button"
						color={confirm?.color}
						disabled={confirm?.disabled}
						loading={confirm?.loading}
						onClick={handleConfirm}
					>
						{confirm?.label ?? intl.formatMessage(intlMessages.confirm)}
					</Button>
				</DialogFooter>
			</DialogPanel>
		</Dialog>
	)
}
