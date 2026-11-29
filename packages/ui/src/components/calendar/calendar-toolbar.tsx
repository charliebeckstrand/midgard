import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { KeyboardEventHandler, ReactNode, RefObject } from 'react'
import { k } from '../../recipes/kata/calendar'
import { IconButton } from '../icon-button'

type CalendarToolbarProps = {
	toolbarRef: RefObject<HTMLDivElement | null>
	onKeyDown: KeyboardEventHandler<HTMLElement>
	prevLabel: string
	nextLabel: string
	onPrev: () => void
	onNext: () => void
	/** Classes for the previous button, such as the roving-focus highlight. */
	prevClassName?: string
	/** Classes for the next button, such as the roving-focus highlight. */
	nextClassName?: string
	/**
	 * The `data-index` of the previous button. The calendar header gives it, so
	 * that a date picker can map a focused button to its header index.
	 */
	prevIndex?: number
	/** The `data-index` of the next button. */
	nextIndex?: number
	/** The center control between the two chevron buttons. */
	children: ReactNode
	/**
	 * The `data-slot` of the row. The calendar header gives `calendar-header`, so
	 * that a date picker can map a focused button to its header zone.
	 */
	slot?: string
	/** Disables the two chevron buttons. */
	disabled?: boolean
}

/**
 * Row of previous and next chevron buttons around a center control. The
 * controls are plain buttons, and each one is a Tab stop. The calendar header
 * and both views of the month/year picker render through it.
 *
 * @internal
 */
export function CalendarToolbar({
	toolbarRef,
	onKeyDown,
	prevLabel,
	nextLabel,
	onPrev,
	onNext,
	prevClassName,
	nextClassName,
	prevIndex,
	nextIndex,
	children,
	slot,
	disabled,
}: CalendarToolbarProps) {
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: a keydown delegation surface for the buttons in the row, not an interactive control. Each button is a Tab stop.
		<div ref={toolbarRef} data-slot={slot} onKeyDown={onKeyDown} className={k().header}>
			{/* A step of the view writes no field, so a locked scope leaves it live. */}
			<IconButton
				lockable={false}
				variant="plain"
				onClick={onPrev}
				disabled={disabled}
				aria-label={prevLabel}
				icon={ChevronLeft}
				mirror
				className={prevClassName}
				data-index={prevIndex}
			/>
			{children}
			<IconButton
				lockable={false}
				variant="plain"
				onClick={onNext}
				disabled={disabled}
				aria-label={nextLabel}
				icon={ChevronRight}
				mirror
				className={nextClassName}
				data-index={nextIndex}
			/>
		</div>
	)
}
