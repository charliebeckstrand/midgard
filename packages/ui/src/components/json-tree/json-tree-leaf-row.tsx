import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/json-tree'
import { JsonTreeNodeKey } from './json-tree-node-key'
import { JsonTreePrimitiveValue } from './json-tree-primitive-value'
import type { FlatSetPosition } from './json-tree-utilities'
import type { JsonValue } from './types'

type JsonTreeLeafRowProps = {
	depth: number
	/** The node path of the row. The copy of the tree finds the value of the row by it. */
	path: string
	keyName?: string | number
	value: JsonValue
	highlighted: boolean
	/** Carries the tree's single Tab stop. Defaults to the root row, until roving moves the stop in the recursive variant; the virtualized variant passes the first rendered row instead. */
	tabbable?: boolean
	/** The id of the treeitem. The windowed tree names each row, so roving can find a row by its index. */
	id?: string
} & Partial<FlatSetPosition>

/**
 * Leaf row for a {@link JsonTree}: a non-expandable `role="treeitem"` showing a
 * key and its scalar value. Shared by the recursive {@link JsonTreeNode} and the
 * virtualized {@link JsonTreeNodeRow}.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * @internal
 */
export function JsonTreeLeafRow({
	depth,
	path,
	keyName,
	value,
	highlighted,
	tabbable,
	id,
	setSize,
	posInSet,
}: JsonTreeLeafRowProps) {
	// A search match is a `<mark>`, as in the Grid, so the markup states the
	// match that the wash shows (WCAG 1.3.1).
	const Content = highlighted ? 'mark' : 'span'

	return (
		<div data-highlighted={dataAttr(highlighted)}>
			<div data-path={path} className={k().row}>
				<div
					id={id}
					role="treeitem"
					aria-level={depth + 1}
					aria-setsize={setSize}
					aria-posinset={posInSet}
					tabIndex={(tabbable ?? depth === 0) ? 0 : -1}
					data-slot="json-node"
					className={k().leaf}
				>
					<span className={k().chevron.spacer} aria-hidden="true" />
					<Content className={k({ highlighted }).content}>
						<JsonTreeNodeKey keyName={keyName} />
						<JsonTreePrimitiveValue value={value} />
					</Content>
				</div>
			</div>
		</div>
	)
}
