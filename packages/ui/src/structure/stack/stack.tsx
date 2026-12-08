import type { FlexProps } from '../flex'
import { Flex } from '../flex'
import type { ResponsiveAlign } from '../flex/variants'

/** Props for {@link Stack}: {@link FlexProps} without `direction`, which Stack fixes to `col`. */
export type StackProps = Omit<FlexProps, 'direction' | 'align'> & {
	/**
	 * Cross-axis alignment. Supports responsive breakpoints.
	 * @defaultValue 'stretch'
	 */
	align?: ResponsiveAlign
}

/**
 * A vertical flex container. It is a Flex with `direction` fixed to `col`. Use
 * Flex directly to lay out along the inline axis. Children stretch across the
 * inline axis and `gap` is explicit, matching Flex. Static leaf: renders in
 * React Server Components.
 */
export function Stack(props: StackProps) {
	return <Flex data-slot="stack" direction="col" {...props} />
}
