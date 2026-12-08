'use client'

import type { ComponentProps } from 'react'
import { createElement } from 'react'
import { useIntl } from '../intl/context'
import type { MessageDescriptor } from '../intl/types'
import { LandmarkContext, useLandmark } from './context'

/** Props for {@link Landmark}: the attributes of the element, its kind, and its name. @internal */
export type LandmarkProps = ComponentProps<'section'> & {
	/**
	 * The landmark of the page: the main landmark, a region (a named
	 * `<section>`), or a complementary landmark (an `<aside>`).
	 */
	as: 'main' | 'section' | 'aside'
	/**
	 * The name of the landmark, as a message of ui. The landmark writes it in
	 * the language of the reader as its `aria-label`. A static layout gives the
	 * message, and the landmark reads the intl, so the layout reads no context.
	 */
	label?: MessageDescriptor
}

/**
 * A landmark of a page. Each layout renders its landmarks of the page through
 * it. The main landmark and a region change inside the main landmark of
 * another layout.
 *
 * @remarks
 * A document has one main landmark, and HTML does not let a `<main>` hold
 * another `<main>`. A layout can sit in the main slot of another layout, such
 * as the preview of an app on a page of docs. The inner layout is then content
 * of the outer main landmark:
 *
 * - `as="main"` renders a `<main>`, or a `<div>` inside another main.
 * - `as="section"` renders a `<section>`. Inside a main, it has no name, so it
 *   is not a region, and the page does not have two regions with one name.
 * - `as="aside"` renders an `<aside>` with its name at each level.
 *
 * `label` names the landmark in the language of the reader, in place of an
 * `aria-label`. A main that steps down to a `<div>` takes no name from it,
 * because a `<div>` has no role to name. Each other attribute and the `ref`
 * reach the element in each case.
 *
 * @internal
 */
export function Landmark({ as, label, ...props }: LandmarkProps) {
	const nested = useLandmark() === 'main'

	const intl = useIntl()

	const name = label === undefined ? props['aria-label'] : intl.formatMessage(label)

	if (as === 'aside') return <aside {...props} aria-label={name} />

	if (as === 'section') {
		return nested ? (
			<section {...props} aria-label={undefined} aria-labelledby={undefined} />
		) : (
			<section {...props} aria-label={name} />
		)
	}

	// JSX checks the `ref` of `<main>` against the `ref` of a `<div>`, so the
	// element comes from `createElement`.
	return (
		<LandmarkContext value="main">
			{nested
				? createElement('div', props)
				: createElement('main', { ...props, 'aria-label': name })}
		</LandmarkContext>
	)
}
