import type { ReactNode } from 'react'
import { useState } from 'react'
import { cn } from 'ui/core'
import { MotionRoot } from 'ui/primitives/motion'
import { useLink } from 'ui/providers/ui'
import * as m from '../../primitives/motion/motion-elements.ts'
import { sen, ugoki } from '../../recipes/kiso/index.ts'

/** Props for {@link HashAnchor}. */
type HashAnchorProps = {
	/** The id of the element that the link goes to. */
	to: string
	/**
	 * Shows the mark only on keyboard focus and on hover, for a link in a long
	 * list, such as the name of each prop of the API reference.
	 *
	 * @defaultValue false
	 */
	reveal?: boolean
	children: ReactNode
}

/**
 * The blue `#` mark before the text. It is the content of a `::before` box, so
 * it is not in the text of the heading. A copy of the heading, a search of the
 * page, and the name of the link do not hold it. The mark shows the focus, so
 * it takes the focus blue of each mode: blue-600 on light and blue-500 on dark.
 * The mark is inline, so its box has the height of the text, and the outline of
 * the link under forced colors is one rectangle.
 */
const MARK = "text-blue-600 dark:text-blue-500 before:me-1.5 before:content-['#']"

/**
 * The link from a heading or a name of a page to its own element, such as the
 * "Playground" heading to `#playground`.
 *
 * A blue `#` mark comes before the text, in a faint blue. On keyboard focus and
 * on hover, the mark changes to the full blue. The color changes, not the
 * opacity, because the mark rests in view (CONVENTIONS §5.14). The mark shows the focus, in place
 * of the focus ring of the library. A click focus does not change the mark.
 * Forced colors give the mark the color of a link in each state, so there a
 * `Highlight` outline around the link shows the keyboard focus.
 *
 * With `reveal`, the mark shows only on keyboard focus and on hover. The mark
 * fades in, and its slot opens, so the text moves to the inline end. The mark
 * and the move show the focus. A touch has no hover, so a tap does not show
 * the mark. Forced colors keep the fade and the move, so the mark needs no
 * outline there. Under reduced motion, the `MotionRoot` makes the slot open
 * at once, because Motion skips a tween of the width, and only the fade plays.
 */
export function HashAnchor({ to, reveal = false, children }: HashAnchorProps) {
	const { component: LinkComponent } = useLink()

	if (reveal) return <RevealAnchor to={to}>{children}</RevealAnchor>

	return (
		<LinkComponent href={`#${to}`} className={cn('group outline-none', sen.forced.ring.outset)}>
			<span
				aria-hidden
				className={cn(
					MARK,
					'text-blue-600/50 group-hover:text-blue-600 group-focus-visible:text-blue-600',
					'dark:text-blue-500/50 dark:group-hover:text-blue-500 dark:group-focus-visible:text-blue-500',
					ugoki.css.color,
					ugoki.css.duration,
				)}
			/>
			{children}
		</LinkComponent>
	)
}

/** The {@link HashAnchor} with `reveal`: the mark shows on keyboard focus and on hover. */
function RevealAnchor({ to, children }: Omit<HashAnchorProps, 'reveal'>) {
	const { component: LinkComponent } = useLink()

	const [focused, setFocused] = useState(false)

	const [hovered, setHovered] = useState(false)

	const shown = focused || hovered

	return (
		<LinkComponent
			href={`#${to}`}
			className="outline-none"
			onFocus={(event) => setFocused(event.currentTarget.matches(':focus-visible'))}
			onBlur={() => setFocused(false)}
			onPointerEnter={(event) => setHovered(event.pointerType !== 'touch')}
			onPointerLeave={() => setHovered(false)}
		>
			<MotionRoot>
				<m.span
					aria-hidden
					// The slot tweens its width, and an inline box has none.
					className={cn('inline-block', MARK)}
					initial={false}
					animate={shown ? { width: 'auto', opacity: 1 } : { width: 0, opacity: 0 }}
					transition={ugoki.glide}
				/>
			</MotionRoot>
			{children}
		</LinkComponent>
	)
}
