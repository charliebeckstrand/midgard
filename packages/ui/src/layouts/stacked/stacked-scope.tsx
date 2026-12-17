'use client'

import type { ComponentProps } from 'react'
import { useId } from 'react'
import { ButtonSkip } from '../../components/button/button-skip'
import { useLandmark } from '../../primitives/landmark/context'
import { Landmark } from '../../primitives/landmark/landmark'
import type { StackProps } from '../../structure/stack'
import { Stack } from '../../structure/stack'
import { StackedLayoutScopeContext, useStackedLayoutScope } from './context'

/**
 * The client scope of `StackedLayout`, and its root {@link Stack}. It holds the
 * id of the main landmark, which the skip link and the landmark share.
 *
 * @internal
 */
export function StackedLayoutScope(props: StackProps) {
	const mainId = useId()

	return (
		<StackedLayoutScopeContext value={mainId}>
			<Stack {...props} />
		</StackedLayoutScopeContext>
	)
}

/**
 * The skip link of the layout ({@link ButtonSkip}), which names the main
 * landmark of the layout.
 *
 * @internal
 */
export function StackedLayoutSkipLink() {
	return <ButtonSkip targetId={useStackedLayoutScope()} />
}

/**
 * The body of the layout: the main landmark of the page, and the target of the
 * skip link. Inside the main landmark of another layout, it is a `<div>`
 * (`Landmark`) with no id, as the page has its own skip link.
 *
 * @internal
 */
export function StackedLayoutMain(props: ComponentProps<'main'>) {
	const mainId = useStackedLayoutScope()

	const enclosed = useLandmark() === 'main'

	return <Landmark as="main" id={enclosed ? undefined : mainId} {...props} />
}
