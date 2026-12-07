import type { CSSProperties } from 'react'
import { Swatch } from '../../components/swatch'
import { cn } from '../../core/cn'
import { focusToneClass } from '../../core/focus/root'
import type { FocusLook } from './focus-look'

/** The ink of a swatch: the focus colors of its look, as a focus ring paints them. */
const INK = 'text-focus-600 dark:text-focus-500'

/**
 * A dot in the colors of a look of the focus ring, beside its name in the
 * Focus picker. A preset gives the swatch its class, and a CSS color goes in
 * the focus variables of the swatch, so the swatch paints the colors that the
 * ring takes, in light and in dark. The swatch of `'aurora'` is under the aurora
 * class, so its hue turns as the ring does.
 *
 * @internal
 */
export function FocusSwatch({ look }: { look: FocusLook }) {
	if ('color' in look) {
		const style = { '--focus-600': look.color, '--focus-500': look.color } as CSSProperties

		return <Swatch shape="circle" className={INK} style={style} />
	}

	if (look.tone === 'aurora') {
		return (
			<span className={cn(focusToneClass('aurora'), 'contents')}>
				<Swatch shape="circle" className={cn(INK, 'focus-hue')} />
			</span>
		)
	}

	return <Swatch shape="circle" className={cn(focusToneClass(look.tone), INK)} />
}
