import { CircleCheckBig, CircleX, Info, TriangleExclamationPoint } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { Glyph } from '../../primitives/glyph/glyph'
import { k } from '../../recipes/kata/alert'
import { hasContent } from '../../utilities/children'
import type { ButtonDefaults } from '../button/context'
import { ButtonDefaultsProvider } from '../button/context'
import { Icon } from '../icon'
import type { AlertProps } from './alert'
import { AlertBody } from './alert-body'
import type { AlertSeverity } from './alert-severity'
import { isPolite, resolveAlertColor } from './alert-severity'

const severityIcons = {
	info: <Glyph icon={Info} />,
	success: <Glyph icon={CircleCheckBig} />,
	warning: <Glyph icon={TriangleExclamationPoint} />,
	error: <Glyph icon={CircleX} />,
} satisfies Record<AlertSeverity, ReactElement>

/**
 * Props for {@link AlertFrame}: the props of {@link Alert} that paint the alert,
 * and the close part of the client tier.
 *
 * @internal
 */
export type AlertFrameProps = Omit<
	AlertProps,
	'closable' | 'defaultOpen' | 'open' | 'onOpenChange' | 'announceOnMount' | 'returnFocusTo'
> & {
	/** The close button, after the content. The client tier gives it. */
	close?: ReactNode
}

/**
 * Resolves the icon and the ARIA role from the severity. An explicit `icon`
 * wins over the icon of the severity, and `icon={false}` removes the icon. The
 * icon of a severity needs a title: beside body text alone, it looks too heavy.
 *
 * @internal
 */
function resolvePresentation(
	severity: AlertSeverity | undefined,
	icon: ReactElement | false | undefined,
	hasTitle: boolean,
): {
	resolvedIcon: ReactElement | undefined
	role: 'status' | 'alert' | undefined
} {
	const severityIcon = severity && hasTitle ? severityIcons[severity] : undefined

	const resolvedIcon = icon === false ? undefined : (icon ?? severityIcon)

	const liveRole = isPolite(severity) ? 'status' : 'alert'

	const role = severity ? liveRole : undefined

	return { resolvedIcon, role }
}

/** Inner grid that lays out the resolved icon, title, description, body, and actions. @internal */
function AlertContent({
	resolvedIcon,
	title,
	description,
	actions,
	actionDefaults,
	children,
}: {
	resolvedIcon: ReactElement | undefined
	title: ReactNode
	description: ReactNode
	actions: ReactNode
	actionDefaults: ButtonDefaults
	children: ReactNode
}) {
	const slots = k({ columns: resolvedIcon !== undefined })

	return (
		<div className={slots.content}>
			{resolvedIcon && <Icon icon={resolvedIcon} className={cn(k().icon)} />}

			{hasContent(title) && <div className={slots.title}>{title}</div>}

			{hasContent(description) && <div className={cn(k().description)}>{description}</div>}

			{hasContent(children) && <AlertBody>{children}</AlertBody>}

			{hasContent(actions) && (
				<div className={slots.actions}>
					<ButtonDefaultsProvider value={actionDefaults}>{actions}</ButtonDefaultsProvider>
				</div>
			)}
		</div>
	)
}

/**
 * The static frame of an {@link Alert}: the root, the icon, the text, the body,
 * and the actions. It holds no state, so an alert that takes no `closable`, no
 * `open`, and no `announceOnMount` renders on the server. The client tier
 * renders the same frame, and gives it the close button.
 *
 * @remarks Static leaf: renders in React Server Components.
 * @internal
 */
export function AlertFrame({
	severity,
	variant,
	color,
	icon,
	title,
	description,
	actions,
	close,
	className,
	children,
	'data-slot': slot = 'alert',
	...props
}: AlertFrameProps) {
	const resolvedColor = resolveAlertColor(severity, color)

	const { resolvedIcon, role } = resolvePresentation(severity, icon, hasContent(title))

	return (
		<div
			data-slot={slot}
			{...props}
			role={role}
			className={cn(k({ variant, color: resolvedColor }).base, className)}
		>
			<AlertContent
				resolvedIcon={resolvedIcon}
				title={title}
				description={description}
				actions={actions}
				actionDefaults={
					variant === 'solid'
						? { variant: 'plain', color: 'inherit' }
						: { variant: 'soft', color: resolvedColor }
				}
			>
				{children}
			</AlertContent>

			{close}
		</div>
	)
}
