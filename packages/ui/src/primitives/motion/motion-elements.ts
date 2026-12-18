'use client'

// The `m` elements of the library. A component imports them as
// `import * as m from '.../motion-elements'` and renders them under a
// `MotionRoot`.
//
// The list holds only the tags that the library renders. A namespace import of
// `motion/react-m` puts each of its 164 elements in the bundle, because the
// bundler keeps the whole namespace object. To animate a new tag, add it here.

import { useIsPresent } from 'motion/react'
import { div as MotionDiv, li as MotionLi, span as MotionSpan } from 'motion/react-m'
import type { ComponentProps, ReactElement } from 'react'
import { createElement } from 'react'

export { circle, create, g, path, rect, text } from 'motion/react-m'

// The HTML tags are `inert` while they exit.
//
// `AnimatePresence` keeps an exiting child in the DOM until its exit animation
// ends, with the props of its last render. A roving container outside the child
// can then move focus to a row in it. The row unmounts at the end of the exit,
// and focus falls to the body. `inert` stops focus, a pointer, and the Tab key,
// and `useA11yRoving` skips each item under an `inert` ancestor.
// Motion also makes the outermost element of an exiting child `inert`, but only
// when it finds that element through a ref or an `m` element. The wrappers do
// not depend on that search, and they also drop `data-open`.
//
// A Motion element reads the presence of the nearest `AnimatePresence` child
// above it, so each `m` element in an exiting subtree is `inert`. Outside an
// `AnimatePresence`, `useIsPresent` is `true`. It does not hold the removal,
// unlike `usePresence`. An open again during the exit clears the value. The
// `inert` prop of the caller stays.
//
// An exiting element also drops `data-open` (CONVENTIONS.md §3.11). The close
// starts the exit, so a style keyed on `data-open` lets go at the same time as
// the motion. A prop keyed on `open` never gets to the exiting subtree.
//
// The SVG tags stay the plain Motion elements: a chart renders many of them,
// and an SVG mark holds no row that roving reaches.

/** The props of an `m` element: `inert`, and no `data-open`, while it exits. */
function exitProps<P extends object>(props: P, inert: boolean | undefined, exiting: boolean): P {
	return exiting ? { ...props, inert: true, 'data-open': undefined } : { ...props, inert }
}

function Div({ inert, ...props }: ComponentProps<typeof MotionDiv>): ReactElement {
	const exiting = !useIsPresent()

	return createElement(MotionDiv, exitProps(props, inert, exiting))
}

function Li({ inert, ...props }: ComponentProps<typeof MotionLi>): ReactElement {
	const exiting = !useIsPresent()

	return createElement(MotionLi, exitProps(props, inert, exiting))
}

function Span({ inert, ...props }: ComponentProps<typeof MotionSpan>): ReactElement {
	const exiting = !useIsPresent()

	return createElement(MotionSpan, exitProps(props, inert, exiting))
}

export { Div as div, Li as li, Span as span }
