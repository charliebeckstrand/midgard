import type { TabListProps } from '../tabs'
import { TabList } from '../tabs'

/** Props for {@link SegmentControl}: identical to {@link TabListProps}. */
export type SegmentControlProps = TabListProps

/**
 * The selectable strip of a {@link Segment}: a preset over `<TabList>` holding the segment items.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function SegmentControl(props: SegmentControlProps) {
	return <TabList {...props} />
}
