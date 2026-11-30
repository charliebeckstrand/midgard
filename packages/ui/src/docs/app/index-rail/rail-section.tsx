import { AnimatePresence } from 'motion/react'
import { cn, dataAttr } from 'ui/core'
import { Icon } from 'ui/icon'
import * as m from '../../../primitives/reduced-motion/reduced-motion-elements.ts'
import { sen, ugoki } from '../../../recipes/kiso/index.ts'
import { sectionIcon, sectionTint } from '../section-icon.tsx'
import { DOT, MIN_DOT, type RailGroup, toKey } from './model.ts'

/**
 * The line that the letters of an open section draw together at rest, in the
 * soft tint of the section, as the dots. The dots replace it while they show.
 * The line is 1 px wide, and each dot has an odd width, and each one centers
 * with auto margins. Thus each one has the same half pixel offset, and each
 * one snaps to the same device pixel, so the dots are exactly on the line.
 */
const LINE =
	'before:absolute before:inset-0 before:mx-auto before:w-px before:bg-current/40 dark:before:bg-current/55 forced-colors:before:bg-[CanvasText]'

/** The delay between the dots of two neighbor letters as they show, in seconds. */
const REVEAL_STAGGER = 0.012

/** The height of the letters of an open section, and the smallest height to which they shrink. */
const open = (letters: number) => ({
	height: `${letters * DOT}rem`,
	minHeight: `${letters * MIN_DOT}rem`,
})

/** The height of the letters of a section that opens or closes. */
const closed = { height: 0, minHeight: 0 }

/** The current dot of a section that closes: it scales out as the letters collapse. */
const dotExit = { scale: 0 }

/**
 * The flex of the mark of a letter with `pages` pages. Each mark has
 * `MIN_DOT` first, and the marks share the rest of the height of the section by
 * the count of their pages. Thus the dot moves through each page at the same
 * speed. Each mark shrinks by the same amount when the section shrinks or
 * collapses.
 */
const share = (pages: number) => ({ flex: `${pages} 1 ${MIN_DOT}rem` })

/**
 * One section of the index rail: the mark of its icon, and after it the marks
 * of its letters. Without `icons`, the mark of the section is a gap that
 * hides the icon, and the root class of a choice with icons can show the icon
 * in it (`RAIL_RULES`). Each mark has the key of its entry in `data-mark`, and the
 * `active` mark has `data-active`.
 *
 * At rest, the letters draw a line, and the dot of the `active` letter is on
 * it, at its home: `slot`, a part of the height of the mark from its top. The
 * scroll of the body moves the dot along the line, also into another section
 * (`useRailActive`). The mark of each letter is as high as its share of the
 * pages of the section. While the section is `revealed`, the dot of each letter
 * shows in place of the line, from the letter `from` outward (-1 is the
 * icon), and the icon of an active section has a wash. The icon under a mouse
 * (`pointed`) has the wash too.
 *
 * The letters open and close with the height of the sidebar list, on the
 * same curve (`ugoki.collapse`). Each letter shares the height of the
 * section, so the line collapses with it. The letters of a section that the
 * root marks as closed hide until the stored state applies (`sectionRules`).
 */
export function RailSectionMarks({
	group,
	icons,
	active,
	slot,
	pointed,
	revealed,
	from,
}: {
	group: RailGroup
	icons: boolean
	active: string | undefined
	slot: number
	pointed: string | undefined
	revealed: boolean
	from: number
}) {
	const { section, letters } = group

	const { ink, wash } = sectionTint(section)

	// The icon has a wash while it is current in a revealed section, or under a mouse.
	const washed = (active === section && revealed) || pointed === section

	return (
		<>
			<span
				data-mark={section}
				data-active={dataAttr(active === section)}
				data-docs-rail-icon=""
				// The height is `ICON` of the model, or `GAP` without the icon.
				className={cn('flex w-7 shrink-0 items-center justify-center', icons ? 'h-7' : 'h-2')}
			>
				<span
					className={cn(
						'h-full max-h-6 w-6 items-center justify-center rounded-md',
						icons ? 'flex' : 'hidden',
						ink,
						washed && `${wash} ${sen.forced.outline}`,
					)}
				>
					<Icon icon={sectionIcon(section)} size={16} />
				</span>
			</span>
			<AnimatePresence initial={false}>
				{letters.length > 0 && (
					<m.div
						key="letters"
						data-docs-rail={section}
						className={cn('relative flex w-7 shrink flex-col', ink, !revealed && LINE)}
						initial={closed}
						animate={open(letters.length)}
						exit={closed}
						transition={ugoki.collapse.slide.transition}
					>
						{letters.map(({ letter, pages }, index) => {
							const key = toKey({ section, letter })

							return (
								<span
									key={key}
									data-mark={key}
									data-active={dataAttr(active === key)}
									className="relative flex min-h-0 items-center justify-center"
									style={share(pages)}
								>
									{/* The dot of the letter, in the soft tint of its section. The bubble shows its letter. */}
									<m.span
										className="absolute inset-0 m-auto size-1.25 rounded-full bg-current/40 dark:bg-current/55 forced-colors:bg-[CanvasText]"
										initial={false}
										animate={{ scale: revealed ? 1 : 0 }}
										transition={
											revealed
												? { ...ugoki.spring.snap, delay: Math.abs(index - from) * REVEAL_STAGGER }
												: ugoki.spring.snap
										}
									/>
									{/* The dot of the current letter, in the solid tint of its section. It is
									in the mark, so the first paint puts it there also when the root hides the
									letters of a closed section above it. A box of no height puts it at its
									home, and the scroll of the body moves it from there (`useRailActive`). A
									box around it scales it out on the curve of the collapse, so the dot
									leaves with the line. */}
									{active === key && (
										<span className="absolute inset-x-0 h-0" style={{ top: `${slot * 100}%` }}>
											<m.span
												className="absolute inset-0"
												initial={false}
												exit={dotExit}
												transition={ugoki.collapse.slide.transition}
											>
												<span
													data-slot="index-rail-dot"
													className={cn(
														'pointer-events-none absolute inset-0 m-auto size-1.75 rounded-full bg-current',
														// The glide to another section (`useRailActive`), on the curve of the spring of an active indicator.
														'motion-safe:data-gliding:transition-[translate] motion-safe:data-gliding:duration-300 motion-safe:data-gliding:ease-[cubic-bezier(0.22,1,0.36,1)]',
														sen.forced.mark,
													)}
												/>
											</m.span>
										</span>
									)}
								</span>
							)
						})}
					</m.div>
				)}
			</AnimatePresence>
		</>
	)
}
