'use client'

import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '../../components/button'
import { Icon } from '../../components/icon'
import { cn } from '../../core/cn'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/grid'
import { groupValueLabel } from './engine/grid-column/label'
import type { GridGroupByOptions } from './grid-data-types'

/**
 * The disclosure button of a group-header row. The group's value and count
 * (`Developer (3)`) sit at the start, or the label of a
 * {@link GridGroupByOptions.header} override. A chevron at the trailing edge
 * points right while collapsed and down while expanded. The client and the
 * manual group rows share it. The visible label is the accessible name, and
 * `aria-expanded` gives the state.
 *
 * @internal
 */
export function GridGroupDisclosure({
	value,
	count,
	columnId,
	header,
	expanded,
	onToggle,
}: {
	value: unknown
	count: number
	/** The grouped column id, which a `header` override receives. */
	columnId: string | number
	header: GridGroupByOptions['header']
	expanded: boolean
	onToggle: () => void
}) {
	const intl = useIntl()

	const label: ReactNode = header
		? header({ columnId, value, count })
		: `${groupValueLabel(value)} (${intl.formatNumber(count)})`

	return (
		<Button
			type="button"
			variant="bare"
			onClick={onToggle}
			// The visible label names the button, and `aria-expanded` gives its state,
			// so the count and a `header` label stay in the name (WCAG 2.5.3).
			aria-expanded={expanded}
			className="p-0"
			suffix={
				<Icon
					icon={expanded ? <Glyph icon={ChevronDown} /> : <Glyph icon={ChevronRight} />}
					className={cn(k.row.group.chevron)}
				/>
			}
		>
			{label}
		</Button>
	)
}
