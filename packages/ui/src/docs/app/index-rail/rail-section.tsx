import { calcGeneratorDuration, spring } from 'motion'
import { AnimatePresence } from 'motion/react'
import { cn, dataAttr } from 'ui/core'
import { Icon } from 'ui/icon'
import * as m from '../../../primitives/motion/motion-elements.ts'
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

/** The spring of the dot of a letter as it shows or hides. */
const DOT_SPRING = ugoki.spring.snap

/**
 * The time that the dot of a letter takes to show, in milliseconds: the time
 * in which Motion brings {@link DOT_SPRING} to rest. The dot under the pointer
 * shows first, and the bubble of a mouse waits for this time
 * (`useRailGesture`). The value follows the spring when the spring changes.
 */
export const DOT_REVEAL = calcGeneratorDuration(spring({ ...DOT_SPRING, keyframes: [0, 1] }))

/** The delay between the dots of two neighbor letters as they show, in seconds. */
const REVEAL_STAGGER = 0.012

/** The height of the letters of an open section, and the smallest height to which they shrink. */
const open = (letters: number) => ({
	height: `${letters * DOT}rem`,
	minHeight: `${letters * MIN_DOT}rem`,
})

/** The height of the letters of a section that opens or closes. */
const closed = { height: 0, minHeight: 0 }

/** The tint of the dot of a letter under a mouse: halfway between the soft tint and the solid tint of the section. */
const POINTED = 'bg-current/70 dark:bg-current/78'

/** The height of the mark of the icon of a section: `ICON` with `icons`, else `GAP` with a `gap`, else none. */
function height(icons: boolean, gap: boolean) {
	if (icons) return 'h-7'

	return gap ? 'h-2' : 'h-0'
}

/** The soft tint of the dot of a letter. */
const SOFT = 'bg-current/40 dark:bg-current/55'

/**
 * One section of the index rail: the mark of its icon, and after it the marks
 * of its letters. Without `icons`, the section has a gap in place of the mark
 * of its icon, with no height when the section has no `gap` (`hasGap`). The gap is not a mark, and it hides the icon, which the root
 * class of a choice with icons can show (`RAIL_RULES`). Each mark has the key
 * of its entry in `data-mark`, and the mark of the last selection,
 * `selected`, has `data-selected`.
 *
 * At rest, the letters draw a line. While the section is `revealed`, the dot of each letter
 * shows in place of the line, from the letter `from` outward (-1 is the
 * icon). The icon under a mouse (`pointed`) has a wash.
 *
 * The letters open and close with the height of the sidebar list, on the
 * same curve (`ugoki.collapse`). Each letter shares the height of the
 * section, so the line collapses with it. The letters of a section that the
 * root marks as closed hide until the stored state applies (`sectionRules`).
 */
export function RailSectionMarks({
	group,
	icons,
	gap,
	selected,
	pointed,
	revealed,
	from,
}: {
	group: RailGroup
	icons: boolean
	gap: boolean
	selected: string | undefined
	pointed: string | undefined
	revealed: boolean
	from: number
}) {
	const { section, letters } = group

	const { ink, wash } = sectionTint(section)

	return (
		<>
			<span
				// A gap is not an entry of the rail (`getEntries`), so it is not a mark.
				data-mark={icons ? section : undefined}
				data-selected={dataAttr(icons && selected === section)}
				data-docs-rail-icon=""
				// The height is `ICON` of the model, or `GAP` without the icon, or none
				// without a gap (`hasGap`). The root class of a choice with icons gives
				// it the height of the icon before hydration (`RAIL_RULES`).
				className={cn('flex w-7 shrink-0 items-center justify-center', height(icons, gap))}
			>
				<span
					className={cn(
						'h-full max-h-6 w-6 items-center justify-center rounded-md',
						icons ? 'flex' : 'hidden',
						ink,
						pointed === section && `${wash} ${sen.forced.outline}`,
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
						{letters.map((letter, index) => {
							const key = toKey({ section, letter })

							return (
								<span
									key={key}
									data-mark={key}
									data-selected={dataAttr(selected === key)}
									className="relative flex min-h-0 flex-1 items-center justify-center"
								>
									{/* The dot of the letter. The bubble shows its letter. */}
									<m.span
										className={cn(
											'absolute inset-0 m-auto size-1.25 rounded-full',
											pointed === key ? POINTED : SOFT,
											'forced-colors:bg-[CanvasText]',
										)}
										initial={false}
										animate={{ scale: revealed ? 1 : 0 }}
										transition={
											revealed
												? { ...DOT_SPRING, delay: Math.abs(index - from) * REVEAL_STAGGER }
												: DOT_SPRING
										}
									/>
								</span>
							)
						})}
					</m.div>
				)}
			</AnimatePresence>
		</>
	)
}
