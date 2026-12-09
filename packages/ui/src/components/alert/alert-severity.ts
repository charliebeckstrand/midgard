import type { AlertVariants } from '../../recipes/kata/alert'

/** Semantic kind of an alert; selects its default color, icon, and ARIA live role. */
export type AlertSeverity = 'info' | 'success' | 'warning' | 'error'

/** The palette color of each severity. Toast reads it too, so the two stay one palette. @internal */
export const severityColors = {
	info: 'blue',
	success: 'green',
	warning: 'amber',
	error: 'red',
} satisfies Record<AlertSeverity, NonNullable<AlertVariants['color']>>

/** The palette color of an alert: its own `color`, else the color of its severity, else zinc. @internal */
export function resolveAlertColor(
	severity: AlertSeverity | undefined,
	color: AlertVariants['color'],
): NonNullable<AlertVariants['color']> {
	return color ?? (severity ? severityColors[severity] : 'zinc')
}

/**
 * Whether a severity is polite: `info` and `success` take `role="status"`, and
 * `warning` and `error` take `role="alert"`. @internal
 */
export function isPolite(severity: AlertSeverity | undefined): boolean {
	return severity === 'info' || severity === 'success'
}
