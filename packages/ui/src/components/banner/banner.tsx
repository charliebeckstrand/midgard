import { cn } from '../../core/cn'
import type { AlertProps } from '../alert'
import { Alert } from '../alert'

/**
 * A sticky banner covers the content that scrolls under it. The soft fill is a
 * 15% wash, and outline and plain have no fill, so the banner paints the fill of
 * its host under its own fill. `::before` takes `--surface-fill`, the fill of
 * the surface that holds the banner, or the page ground with no surface.
 * `::after` inherits the fill and the box shadow of the banner and paints them
 * over that ground. Sticky makes the banner a stacking context, so the two
 * layers sit under its content. They also sit over the own background and inset
 * ring of the banner, so `::after` repeats the inset ring of the outline
 * variant.
 *
 * @internal
 */
const stickyFill = [
	'sticky top-0 z-40',
	'before:absolute before:inset-0 before:-z-10',
	'before:bg-(--surface-fill,var(--color-white))',
	'dark:before:bg-(--surface-fill,var(--color-zinc-950))',
	'after:absolute after:inset-0 after:-z-10 after:bg-inherit after:[box-shadow:inherit]',
]

/** Props for {@link Banner}; the full {@link AlertProps} surface plus `sticky`. */
export type BannerProps = Omit<AlertProps, 'closable'> & {
	/**
	 * Shows a close button that closes the banner.
	 * @defaultValue true
	 */
	closable?: AlertProps['closable']
	/**
	 * Pins the banner to the top of its scroll container. A sticky banner
	 * paints the fill of its host under its own fill, so the content that
	 * scrolls under it stays hidden in each variant.
	 * @defaultValue false
	 */
	sticky?: boolean
}

/**
 * A message bar across the full width of the page. It is an {@link Alert} with
 * square corners. Closable by default and optionally `sticky` to pin it to the
 * top of its scroll container. It forwards the severity, the content props
 * (`title`, `description`, `actions`, and `children`), and the open-state
 * controls of Alert.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * Unlike Alert, `closable` defaults to `true`.
 */
export function Banner({ sticky = false, closable = true, className, ...props }: BannerProps) {
	return (
		<Alert
			data-slot="banner"
			closable={closable}
			className={cn('w-full rounded-none', sticky && stickyFill, className)}
			{...props}
		/>
	)
}
