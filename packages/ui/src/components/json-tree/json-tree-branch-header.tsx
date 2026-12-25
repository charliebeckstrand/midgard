'use client'

import { ChevronRight } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { useId } from 'react'
import { dataAttr } from '../../core/data-attr'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/json-tree'
import { Icon } from '../icon'
import { branchToggleKey } from '../tree/tree-keyboard'
import { markBranchToggle } from './json-tree-keyboard'
import { JsonTreeNodeKey } from './json-tree-node-key'
import type { FlatSetPosition } from './json-tree-utilities'

/** The summary of a branch, such as "3 items". */
const itemsMessage = defineMessage<{ count: number }>({
	id: 'ui.jsonTree.items',
	defaultMessage: '{count, plural, one {# item} other {# items}}',
	description: 'The count of the items in an object or an array of a JSON tree, such as "3 items".',
})

type JsonTreeBranchHeaderProps = {
	depth: number
	/** The node path of the row. The copy of the tree finds the value of the row by it. */
	path: string
	keyName?: string | number
	isArray: boolean
	open: boolean
	count: number
	highlighted: boolean
	/** Carries the tree's single Tab stop. Defaults to the root row, until roving moves the stop in the recursive variant; the virtualized variant passes the first rendered row instead. */
	tabbable?: boolean
	/** The id of the treeitem. The windowed tree names each row, so roving can find a row by its index. */
	id?: string
	/** The id of the child group, which the open row owns. The virtualized variant has no group and omits it. */
	groupId?: string
	/**
	 * Whether the row opens and closes its branch. A row that does not is a
	 * plain treeitem: it has no chevron and no `aria-expanded`, and the branch
	 * stays open. That row has `data-fixed`, so the tree moves `ArrowRight` to
	 * the first child and `ArrowLeft` to the parent.
	 *
	 * @defaultValue true
	 */
	collapsible?: boolean
	onToggle: () => void
} & Partial<FlatSetPosition>

/**
 * Branch row for a {@link JsonTree}: a `role="treeitem"` toggle button showing
 * the key, the open/close bracket, and (while collapsed) an item-count
 * summary. Shared by the recursive {@link JsonTreeNode} and the virtualized
 * {@link JsonTreeNodeRow}. The row takes its name from its own content through
 * `aria-labelledby`. In the recursive variant, the child group is a sibling of
 * the row, so the open row owns it through `aria-owns`. A row that is not
 * `collapsible` shows the key and the open bracket without a toggle.
 *
 * @internal
 */
export function JsonTreeBranchHeader({
	depth,
	path,
	keyName,
	isArray,
	open,
	count,
	highlighted,
	tabbable,
	id,
	setSize,
	posInSet,
	groupId,
	collapsible = true,
	onToggle,
}: JsonTreeBranchHeaderProps) {
	const contentId = useId()

	const intl = useIntl()

	const openBracket = isArray ? '[' : '{'
	const closeBracket = isArray ? ']' : '}'

	// The summary shows only for a branch with items.
	const summary = intl.formatMessage(itemsMessage, { count })

	// The row opens on the arrow toward its children and closes on the arrow
	// back. The tree moves focus on the other two cases.
	const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (!branchToggleKey(event, open)) return

		event.preventDefault()

		markBranchToggle(event)

		onToggle()
	}

	// A search match is a `<mark>`, as in the Grid, so the markup states the
	// match that the wash shows (WCAG 1.3.1).
	const Content = highlighted ? 'mark' : 'span'

	const content = (
		<Content id={contentId} className={k({ highlighted }).content}>
			<JsonTreeNodeKey keyName={keyName} />
			<span className={k().punctuation}>{openBracket}</span>
			{!open && (
				<>
					{count > 0 && <span className={k().summary}>{summary}</span>}
					<span className={k().punctuation}>{closeBracket}</span>
				</>
			)}
		</Content>
	)

	// The group is a sibling of the row, so the row owns it. The group is in the
	// DOM while the row is open, so the reference never dangles.
	const owns = groupId && open ? groupId : undefined

	const tabIndex = (tabbable ?? depth === 0) ? 0 : -1

	if (!collapsible) {
		return (
			<div data-path={path} className={k().row}>
				<div
					id={id}
					role="treeitem"
					aria-owns={owns}
					aria-labelledby={contentId}
					aria-level={depth + 1}
					aria-setsize={setSize}
					aria-posinset={posInSet}
					tabIndex={tabIndex}
					data-fixed=""
					className={k().leaf}
				>
					<span className={k().chevron.spacer} aria-hidden="true" />
					{content}
				</div>
			</div>
		)
	}

	return (
		<div data-path={path} className={k().row}>
			<button
				type="button"
				id={id}
				role="treeitem"
				aria-expanded={open}
				aria-owns={owns}
				// The content of the row names it, so the text of the owned group stays out.
				aria-labelledby={contentId}
				aria-level={depth + 1}
				aria-setsize={setSize}
				aria-posinset={posInSet}
				tabIndex={tabIndex}
				data-slot="json-node-toggle"
				data-open={dataAttr(open)}
				className={k().toggle}
				onClick={onToggle}
				onKeyDown={handleKeyDown}
			>
				<span data-open={dataAttr(open)} className={k().chevron.base} aria-hidden="true">
					<Icon icon={ChevronRight} size="sm" />
				</span>
				{content}
			</button>
		</div>
	)
}
