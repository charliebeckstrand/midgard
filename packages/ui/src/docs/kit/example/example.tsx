import { useComposedRefs } from 'motion/react'
import type { FocusEvent, PointerEvent, ReactNode, Ref } from 'react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CodeBlock, primeCodeBlock } from 'ui/code'
import { Collapse, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { cn, createContext, dataAttr } from 'ui/core'
import { Heading } from 'ui/heading'
import { defineMessage, defineMessages, useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { hasCodeBlockHighlight, warmCodeBlock } from '../../../components/code/code-block.tsx'
import { ToastHost } from '../../../components/toast/toast-host.tsx'
import { useIsRtl } from '../../../hooks/use-is-rtl.ts'
import type { PanelResize } from '../../../hooks/use-panel-resize.ts'
import { usePanelResize } from '../../../hooks/use-panel-resize.ts'
import { useStableEvent } from '../../../hooks/use-stable-event.ts'
import { BreakpointFrame } from '../../../primitives/breakpoint/breakpoint-frame.tsx'
import { focusFromInput } from '../../../primitives/focus/focus-from-input.ts'
import { Splitter } from '../../../primitives/splitter/splitter.tsx'
import { holdTouchScroll } from '../../../primitives/touch/touch-axis-intent.ts'
import type { TouchTap } from '../../../primitives/touch/use-touch-tap.ts'
import { useTouchTap } from '../../../primitives/touch/use-touch-tap.ts'
import { hannou, sen } from '../../../recipes/kiso/index.ts'
import { getOrCompute } from '../../../utilities/get-or-compute.ts'
import type { LazyModule } from '../../../utilities/lazy-module.ts'
import { createLazyModule } from '../../../utilities/lazy-module.ts'
import type { Size } from '../../../utilities/size.ts'
import type { ExampleCode, ExampleMeta } from '../../plugin/examples.ts'
import { HashAnchor } from '../hash-anchor.tsx'
import { exampleTitle } from '../names.ts'
import { useLoadThenOpen } from '../use-load-then-open.ts'
import { ExampleActions } from './example-actions.tsx'
import { ExampleIsland } from './example-island.tsx'
import type { Remount } from './example-remount.tsx'
import { RemountButton } from './example-remount.tsx'
import type { ControlledBy } from './use-demo-controls.tsx'
import { useDemoControls } from './use-demo-controls.tsx'
import type { RemountState } from './use-remount.ts'
import { useRemount } from './use-remount.ts'

const messages = defineMessages({
	showCode: {
		id: 'docs.example.showCode',
		defaultMessage: 'Show code',
		description:
			'The label of the button under an example that shows the source code of the example.',
	},
	hideCode: {
		id: 'docs.example.hideCode',
		defaultMessage: 'Hide code',
		description:
			'The label of the button under an example that hides the source code of the example.',
	},
	resizeWidth: {
		id: 'docs.example.resizeWidth',
		defaultMessage: 'Resize example width',
		description:
			'The name of the handle on the end border of an example that changes the width of the example, by a drag or by the arrow keys.',
	},
	resizeHeight: {
		id: 'docs.example.resizeHeight',
		defaultMessage: 'Resize example height',
		description:
			'The name of the handle on the bottom border of an example that changes the height of the example, by a drag or by the arrow keys.',
	},
})

// The size of the instance area in pixels, such as "640 × 480".
const sizeMessage = defineMessage<Size>({
	id: 'docs.example.size',
	defaultMessage: '{width} × {height}',
	description:
		'The size of an example in pixels, which shows while the reader resizes the example, such as "640 × 480".',
})

// One side of an example in pixels, which a screen reader speaks as the value
// of a resize handle, such as "640 pixels".
const pixelsMessage = defineMessage<{ pixels: number }>({
	id: 'docs.example.pixels',
	defaultMessage: '{pixels} pixels',
	description:
		'The width or the height of an example in pixels, which a screen reader speaks as the value of the handle that resizes the example, such as "640 pixels".',
})

function isExample(component: object): component is ExampleMeta {
	return 'title' in component && 'code' in component
}

/**
 * The {@link ExampleMeta} that the plugin adds to the default export of an
 * example module. It throws for any other component.
 */
export function getMeta(component: { readonly name: string }): ExampleMeta {
	if (!isExample(component)) {
		throw new Error(`docs: ${component.name} is not the default export of an example in pages/`)
	}

	return component
}

// The code of each example, as a chunk, by the loader of the example. Each
// frame of an example shares the load, also a frame whose meta has another
// title, as `ExampleState` gives. The examples of a folder share one code
// module.
const codeModules = new WeakMap<ExampleMeta['code'], LazyModule<ExampleCode>>()

/** The code of the example of `meta`, as a chunk that loads once. */
function getCodeModule(meta: ExampleMeta): LazyModule<ExampleCode> {
	return getOrCompute(codeModules, meta.code, () =>
		createLazyModule(() =>
			meta.code().then((code) => {
				// The markup from the build paints in the first frame of the block.
				primeCodeBlock({ code: code.code, ...code.highlight })

				return code
			}),
		),
	)
}

/**
 * The code that the block of "Show code" shows: `printed` when the cache of
 * `CodeBlock` holds its highlight. Else the last code that had its highlight,
 * until the highlight of `printed` lands. A change of a prop of a playground
 * thus replaces highlighted code with highlighted code, and the block never
 * shows the plain fallback. When the highlight fails, `printed` shows plain.
 */
function useShownCode(printed: string | null): string | null {
	const [held, setHeld] = useState<string | null>(null)

	const ready = printed !== null && hasCodeBlockHighlight(printed)

	// The render keeps the code that it paints highlighted, so a later change
	// shows it until the new code has its highlight.
	if (ready && held !== printed) setHeld(printed)

	useEffect(() => {
		if (printed === null) return

		const wait = warmCodeBlock(printed)

		if (wait === undefined) return

		let live = true

		wait.then(() => {
			if (live) setHeld(printed)
		})

		return () => {
			live = false
		}
	}, [printed])

	return ready ? printed : (held ?? printed)
}

function Code({
	code,
	print,
}: {
	code: ExampleCode | null
	print?: (code: ExampleCode) => string
}) {
	const shown = useShownCode(code && (print ? print(code) : code.code))

	if (shown === null) return null

	return (
		<CodeBlock
			code={shown}
			className="rounded-t-none border-t border-zinc-200 dark:border-zinc-800"
		/>
	)
}

/** "Show code" and the code of an example, under the instance. `triggerRef` gets the "Show code" button. */
function ShowCode({
	meta,
	print,
	triggerRef,
}: {
	meta: ExampleMeta
	print?: (code: ExampleCode) => string
	triggerRef: Ref<HTMLButtonElement>
}) {
	const intl = useIntl()

	// The code that the block shows is highlighted before "Show code" opens. The
	// build highlights the file of the example. A playground adds an attribute
	// for each of its props, so the worker highlights that code. A close shows no
	// code, so it does not wait.
	const ready = useStableEvent((code: ExampleCode, next: boolean | undefined) =>
		next === false ? undefined : warmCodeBlock(print ? print(code) : code.code),
	)

	// The code module and the highlight of its code load in idle time, so "Show
	// code" opens at once. They load before that when the reader points at
	// "Show code" or focuses it, and "Show code" opens when both are ready.
	const {
		module: code,
		open,
		change,
		warm,
	} = useLoadThenOpen({
		initial: false,
		lazy: getCodeModule(meta),
		ready,
	})

	return (
		<Collapse animate="slide" open={open} onOpenChange={(next) => change(() => next)}>
			<div className="border-t border-zinc-200 dark:border-zinc-800">
				<CollapseTrigger
					ref={triggerRef}
					className="flex px-4 py-2 text-sm focus-visible:-outline-offset-2 not-aria-expanded:rounded-es-[calc(var(--radius-lg)-1px)]"
					onPointerEnter={warm}
					onPointerDown={warm}
					onFocus={warm}
				>
					{intl.formatMessage(open ? messages.hideCode : messages.showCode)}
				</CollapseTrigger>
			</div>
			<CollapsePanel>
				<Code code={code} print={print} />
			</CollapsePanel>
		</Collapse>
	)
}

/**
 * How long a press stays on a splitter before the size readout and the active
 * border show, in milliseconds. A click and a double click end sooner, so they
 * do not flash the readout or the border.
 */
const HOLD_DELAY = 250

/**
 * The width and the height of `target` in pixels, while `active`, and `null`
 * otherwise. It measures only while `active`, so an idle frame does no work.
 * The first size is measured before the paint, so a splitter that takes the
 * focus has its value text at once.
 */
function useFrameSize(target: HTMLElement | null, active: boolean): Size | null {
	const [size, setSize] = useState<Size | null>(null)

	useLayoutEffect(() => {
		if (!active || target === null) return

		setSize({ width: target.clientWidth, height: target.clientHeight })

		// The observer reports each change of the size.
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return

			setSize({
				width: Math.round(entry.contentRect.width),
				height: Math.round(entry.contentRect.height),
			})
		})

		observer.observe(target)

		return () => {
			observer.disconnect()

			setSize(null)
		}
	}, [active, target])

	return size
}

/** Whether `pressed` stayed `true` for {@link HOLD_DELAY}. */
function useHeld(pressed: boolean): boolean {
	const [held, setHeld] = useState(false)

	useEffect(() => {
		if (!pressed) return

		const timer = setTimeout(() => setHeld(true), HOLD_DELAY)

		return () => {
			clearTimeout(timer)

			setHeld(false)
		}
	}, [pressed])

	return held
}

/** The pointer handlers of a resize splitter, from {@link useSplitterPointer}. */
type SplitterPointer = Pick<TouchTap, 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'> & {
	onPointerDown: (event: PointerEvent<HTMLElement>) => void
	onDoubleClick: () => void
	/** Marks the splitter while a press holds it or its pointer resizes the frame. */
	'data-resizing': '' | undefined
}

/**
 * The pointer handlers of a resize splitter. A press starts the drag of
 * `resize`, and a double click or a double tap puts the frame back at its
 * default size.
 *
 * `data-resizing` marks the splitter after the press holds for
 * {@link HOLD_DELAY} or its pointer resizes the frame, until the release. The
 * active border and the size readout read it, so a click, a tap, or a double
 * click or tap changes neither.
 *
 * A touch screen does not send a `dblclick` for each double tap on a grip, so
 * the taps come from the pointer events. A double tap that also sends a
 * `dblclick` resets the frame twice, which is one reset.
 *
 * The second tap lifts while its drag is in flight. The reset ends that drag,
 * so its release sets no size after the reset.
 *
 * The press gives the splitter the focus, so the arrow keys resize the frame
 * after a drag. A touch drag makes no click, so the focus of the browser
 * comes only after a tap. The focus of a press shows no focus ring.
 */
function useSplitterPointer(resize: PanelResize): SplitterPointer {
	const tap = useTouchTap((_clientX, _clientY, count) => {
		if (count % 2 === 0) resize.reset()
	})

	const pressed = resize.handleProps['data-dragging'] !== undefined

	const held = useHeld(pressed)

	return {
		onPointerDown: (event) => {
			tap.onPointerDown(event)

			focusFromInput(event.currentTarget, { preventScroll: true })

			resize.handleProps.onPointerDown(event)
		},
		onPointerMove: tap.onPointerMove,
		onPointerUp: tap.onPointerUp,
		onPointerCancel: tap.onPointerCancel,
		onDoubleClick: resize.reset,
		'data-resizing': dataAttr(pressed && (held || resize.moved)),
	}
}

/**
 * The size of the instance area for the value text of the splitters, and the
 * size that the readout shows. Both are `null` while the frame is idle.
 */
type FrameReadout = { size: Size | null; readout: Size | null }

/**
 * The size of the instance area while a press holds a splitter or a splitter
 * has the keyboard focus. The readout shows the size while the splitter has
 * the keyboard focus. During a press, it shows the size only while the
 * splitter is `resizing` (see {@link useSplitterPointer}), so a click, a tap,
 * or a double click or tap on a splitter shows no size.
 */
function useFrameReadout(
	area: HTMLElement | null,
	press: { pressed: boolean; resizing: boolean },
	keyFocus: boolean,
): FrameReadout {
	const size = useFrameSize(area, press.pressed || keyFocus)

	return { size, readout: keyFocus || press.resizing ? size : null }
}

/** The size of the instance area, in the top end corner of the frame. */
function FrameSize({ size }: { size: Size }) {
	const intl = useIntl()

	return (
		<span
			aria-hidden
			data-slot="example-size"
			className="pointer-events-none absolute end-2 top-2 z-10 rounded-md bg-zinc-950/80 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums dark:bg-white/80 dark:text-zinc-950"
		>
			{intl.formatMessage(sizeMessage, size)}
		</span>
	)
}

/**
 * The box of the frame. Its border shows as active while the pointer is on
 * the width splitter after it, or while the splitter is resizing (see
 * {@link useSplitterPointer}).
 */
const FRAME_BOX = [
	'overflow-auto rounded-lg border border-zinc-200 dark:border-zinc-800',
	'[@media(hover:hover)]:has-[~hr:hover]:border-zinc-400 has-[~hr[data-resizing]]:border-zinc-400',
	'dark:[@media(hover:hover)]:has-[~hr:hover]:border-zinc-600 dark:has-[~hr[data-resizing]]:border-zinc-600',
].join(' ')

/**
 * The touch grip of the width splitter, at the middle of the end border. Where
 * the primary pointer is coarse, only the grip takes the pointer: its
 * `::before` is the hit area, and its `::after` is the bar. The hit area goes
 * 1rem to each side of the border: in the frame, as far as the padding of the
 * instance box (`InstanceBox`), and out of the frame, as far again. The bar
 * has an odd width, so it centers on the 1px border at whole pixels.
 */
const WIDTH_GRIP = [
	'pointer-coarse:pointer-events-none',
	"before:absolute before:start-[calc(50%-1rem)] before:top-[calc(50%-1.5rem)] before:hidden before:h-12 before:w-8 before:content-[''] pointer-coarse:before:pointer-events-auto pointer-coarse:before:block",
	"after:absolute after:start-[calc(50%-3px)] after:top-[calc(50%-1rem)] after:hidden after:h-8 after:w-[5px] after:content-[''] pointer-coarse:after:block",
].join(' ')

/** The touch grip of the height splitter, as {@link WIDTH_GRIP} is for the width. */
const HEIGHT_GRIP = [
	'pointer-coarse:pointer-events-none',
	"before:absolute before:inset-y-0 before:start-[calc(50%-1.5rem)] before:hidden before:w-12 before:content-[''] pointer-coarse:before:pointer-events-auto pointer-coarse:before:block",
	"after:absolute after:start-[calc(50%-1rem)] after:top-[calc(50%-3px)] after:hidden after:h-[5px] after:w-8 after:content-[''] pointer-coarse:after:block",
].join(' ')

// The frame stops at its CSS minimum width.
function frameFloor(frame: HTMLElement): number {
	return Number.parseFloat(getComputedStyle(frame).minWidth)
}

// The frame stops at the width of its column.
function frameCeiling(frame: HTMLElement): number {
	return frame.parentElement?.clientWidth ?? frame.clientWidth
}

// The viewport of an example stops at its CSS minimum height.
function viewportFloor(viewport: HTMLElement): number {
	return Number.parseFloat(getComputedStyle(viewport).minHeight)
}

// The viewport of an example stops at the height of the window, as no page
// has a viewport that is taller than the window.
function viewportCeiling(viewport: HTMLElement): number {
	return Math.max(window.innerHeight, viewportFloor(viewport))
}

/**
 * The width of the instance box.
 *
 * - `content`: as wide as the instance, and at least 24rem.
 * - `column`: a form column of 24rem, or the width of a narrower frame, for
 *   fields that fill their container.
 * - `surface`: the width of the frame, for a surface of a page.
 * - `ratio`: the width of the frame, and the frame starts at half the column,
 *   for a surface that keeps an aspect ratio.
 */
export type FrameBox = 'content' | 'column' | 'surface' | 'ratio'

/** The props of an example frame that set the box of the instance. */
export type FrameOptions = {
	/**
	 * Sets the width of the instance box.
	 *
	 * @defaultValue 'content'
	 */
	box?: FrameBox
	/**
	 * Sets the width that the frame starts at, as a CSS length, in place of the
	 * start width of `box`. A drag sets the width as for each other frame, and the
	 * frame does not become wider than the column.
	 */
	startWidth?: string
	/**
	 * Makes the instance area a viewport of 32rem in height, for an instance that
	 * opens an overlay, a popover, or a toast. The instance is at the center of
	 * the area, and the surfaces stay in the area. A drag on the bottom border of
	 * the area sets the height of the viewport.
	 */
	viewport?: boolean
	/**
	 * Makes the instance the page of the viewport, for a layout such as
	 * `SidebarLayout`. The instance fills the viewport with no padding, as a
	 * layout fills a window. It has an effect only with `viewport`.
	 */
	page?: boolean
	/**
	 * Adds a button that mounts the instance again, in a header line over the
	 * instance, so the example holds no button of its own for it. `reset` gives "Reset", for an
	 * example that changes its state, such as a close, a delete, or an edit.
	 * `replay` gives "Replay", for an example that animates when it mounts.
	 */
	remount?: Remount
}

// The frame options of a page. Each frame of the page uses them, and the props
// of a frame override them.
const [FrameDefaultsContext, useFrameDefaults] = createContext<FrameOptions>('FrameDefaults', {
	default: {},
})

/**
 * Gives each example frame in `children` the same frame options. A page whose
 * component opens a portal, such as a dialog or a toast, gives `viewport` to
 * each of its frames in one place, so a new example of the page cannot leave it
 * out. A frame that sets an option overrides the default of the page. A tab of
 * the page can set more options: its `FrameDefaults` keeps each option of the
 * page that it does not set.
 *
 * @example
 * <FrameDefaults viewport>
 *   <ExamplePlayground of={DialogPlayground} api={api} />
 *   <Example of={WithForm} />
 * </FrameDefaults>
 */
export function FrameDefaults({ children, ...options }: FrameOptions & { children: ReactNode }) {
	return (
		<FrameDefaultsContext value={{ ...useFrameDefaults(), ...options }}>
			{children}
		</FrameDefaultsContext>
	)
}

// The classes of the instance box for each width. A box that is not the width
// of the frame puts phrasing children on a row that wraps.
const boxClasses: Record<FrameBox, string> = {
	content:
		'w-max min-w-[min(24rem,100%)] max-w-full phrasing:flex-row phrasing:flex-wrap phrasing:items-center',
	column: 'w-sm max-w-full phrasing:flex-row phrasing:flex-wrap phrasing:items-center',
	surface: 'w-full',
	ratio: 'w-full',
}

/**
 * The box of the instance. A `page` is the page of the viewport, with no
 * padding. Each other instance is in a padded flex box, with the width that
 * `box` sets.
 *
 * In a `viewport`, the instance is at the center of the area, so the empty
 * area reads as a stage for the surface that the instance opens. Auto margins
 * center the box, so an instance that is taller than the area starts at the
 * top and scrolls, and is not cut at the top. A surface opens against the
 * area and not against the box, so the box has no minimum width there. A
 * lone trigger is at the center, and a row of triggers that wraps centers each
 * line.
 */
function InstanceBox({
	box,
	page,
	viewport = false,
	children,
}: {
	box: FrameBox
	page: boolean
	viewport?: boolean
	children: ReactNode
}) {
	if (page) return <div data-slot="example-instance">{children}</div>

	return (
		<div className={viewport ? 'flex min-h-full p-4' : 'p-4'}>
			<Stack
				data-slot="example-instance"
				gap="lg"
				className={cn(boxClasses[box], viewport && 'm-auto min-w-0 phrasing:justify-center')}
			>
				{children}
			</Stack>
		</div>
	)
}

/**
 * The header line over the instance: the controls of the example at the start,
 * and Reset or Replay at the end. On a phone, each control has a line of its
 * own, so a long value of one control does not wrap the next for some values
 * and not for others. On a wider screen, the controls fill the line, with the
 * space between them. It shows only while it has a control or a
 * button to give, so a frame with neither has no empty line over the instance.
 *
 * Under reduced motion, the `motion-reduce` variant hides Replay, and the
 * header too when Replay is its only content. The variant reads the platform
 * setting and the `reduced-motion` root class, so the server paints the final
 * header and hydration does not move the instance.
 */
function FrameHeader({
	controls,
	remount,
	remounter,
}: {
	controls: ReactNode
	remount: Remount | undefined
	remounter: RemountState
}) {
	const button = remount !== undefined && remounter.shown

	if (!controls && !button) return null

	const replay = remount === 'replay'

	return (
		<Flex
			data-slot="example-header"
			gap="sm"
			align="center"
			wrap
			className={cn(
				'border-b border-zinc-200 dark:border-zinc-800',
				controls ? 'px-4 py-2' : 'px-2 py-0.5',
				!controls && replay && 'motion-reduce:hidden',
			)}
		>
			{controls && (
				<Flex
					direction={{ initial: 'col', sm: 'row' }}
					gap="sm"
					align={{ initial: 'start', sm: 'center' }}
					justify={{ sm: 'between' }}
					wrap
					className="grow"
				>
					{controls}
				</Flex>
			)}
			{button && (
				<div className={cn('ms-auto', replay && 'motion-reduce:hidden')}>
					<RemountButton kind={remount} ref={remounter.ref} onRemount={remounter.remount} />
				</div>
			)}
		</Flex>
	)
}

type FrameProps = FrameOptions & {
	meta: ExampleMeta
	/**
	 * The content at the end of the line of the title, such as the Reset of a
	 * playground. The line has the height of the title with the content and
	 * without it, so the frame does not move.
	 */
	titleSuffix?: ReactNode
	/** The controls on a line under the title, such as the fields of a playground. */
	actions?: ReactNode
	/** Writes the code of the block. The block shows the code of the file when it is not given. */
	print?: (code: ExampleCode) => string
	/** Shows the Actions under the instance before the first call too, as a Controlled example does. */
	showActions?: boolean
	/** The controls that drive the instance, at the start of the header line over it. */
	controls?: ReactNode
	children: ReactNode
}

/**
 * The frame of an example: the title, the instance, and "Show code".
 *
 * The title is a link to the frame. Its id is the file name of the example,
 * such as `with-icon`, so a reader can share the address of one example.
 *
 * An example shows one case, and holds no control whose only job is to drive
 * the demo (CONVENTIONS.md §13.15). With `remount`, the frame gives the one such
 * control that a reader needs: a button that mounts the instance again, in a
 * header line over the instance. The header also holds the controls of an
 * example that a reader drives (see {@link Example}), at its start. The
 * header shows only while it has a control or a button. "Reset" puts an example back in its first state after a
 * close or a delete, and "Replay" plays the animation of an example again. The
 * button is not in the code of the example. Reset shows after the example
 * changes its state, and Replay shows while the reader allows motion, through
 * the `motion-reduce` variant. When the
 * instance of a `reset` frame removes the element that has the focus, the
 * focus goes to "Reset".
 *
 * By default, the instance box is as wide as the instance, and at least 24rem,
 * as a form column on a page. When each child of the box is phrasing content,
 * such as a button or a badge, the children make a row that wraps. Otherwise
 * they stack.
 * The box is a flex box, and its gap spaces the children. A margin does not
 * cross a wrapper that has `display: contents`, such as the wrapper of a menu,
 * but the gap does.
 * A drag on the end border of the frame resizes the frame, so a reader can see
 * how the instance responds to a narrow column. A window splitter that is 24px
 * wide sits across the border. A double click or a double tap on the splitter
 * puts the frame back at its default width. When the drag changes the size, or
 * the press stays on the splitter for a short time, the border shows as active,
 * and the top end corner of the frame shows the width and the height of the
 * instance area in pixels, until the release. A click, a tap, and a double
 * click or tap change neither.
 *
 * The instance area is a breakpoint frame (`BreakpointFrame`). Its breakpoints
 * read the width of the area and not the width of the viewport, in the CSS
 * (`app.css`) and in `useResponsiveValue`. Thus the instance changes at each
 * breakpoint as a page does when a reader makes the window narrower.
 *
 * A dialog, a popover, or a toast of an instance goes to the body, and reads
 * the viewport. With `viewport`, the area is a viewport for these surfaces
 * too, as a window is for a page. The area is 32rem high, the instance is
 * at the center of the area, and the instance scrolls in it. Each surface
 * renders in the area, covers only the area, and reads the breakpoints of the
 * area. `useToast` in the instance uses a queue of the area, so its toasts
 * also show in the area. A drag on the bottom border of the area sets its
 * height, from 10rem to the height of the window, and a double click or a
 * double tap on it puts the area back at its default height. The size readout shows during
 * that drag too. With `page` also, the instance is the page of the
 * viewport: it has no padding, and `100cqh` in it is the height of the area.
 * A layout thus fills the area as it fills a window, and its drawers and
 * sheets stay in the area.
 *
 * Where the primary pointer is coarse, only a grip at the middle of the border
 * resizes the frame. The grip of the end border goes 1rem to each side of the
 * border, which is the padding of the instance box. The splitter and its grip
 * keep the pan along the border (`hannou.drag`). A swipe that moves more across
 * the border than along it, past the slop of a tap, resizes the frame. Each
 * other swipe scrolls the page, from the grip too, and sets no size.
 *
 * A surface of a page, such as a chart, a map, or a document viewer, takes the
 * width of its container and has no width of its own. In a box that is as
 * wide as its content, it gets only the 24rem minimum. With `box="surface"`,
 * the box fills the frame.
 *
 * A surface that keeps an aspect ratio, such as a chart, a map, a document
 * viewer, or a grid of photos, gets taller as it gets wider. In the full column,
 * it can be taller than the screen. With `box="ratio"`, the box fills the
 * frame, and the frame starts at half the column but not narrower than 32rem.
 * The frame does not become wider than the column. A drag sets the width as for each
 * other frame.
 *
 * A field fills its container, and the page or the form sets the width. In a
 * box that is as wide as its content, a long message or a row of tags makes
 * the box and thus the field wider. With `box="column"`, the box is a form
 * column of 24rem, and the full width of a narrower frame, so each field of a
 * page has the same width. A page of fields gives `box="column"` to each of
 * its frames with {@link FrameDefaults}.
 *
 * A {@link FrameDefaults} around the frame gives the options that the frame
 * does not set.
 */
export function Frame(props: FrameProps) {
	const {
		meta,
		titleSuffix,
		actions,
		print,
		showActions = false,
		controls,
		box = 'content',
		startWidth,
		viewport = false,
		page = false,
		remount,
		children,
	} = { ...useFrameDefaults(), ...props }

	// The frame stays at its start edge, and the drag moves its end edge.
	const rtl = useIsRtl()

	const intl = useIntl()

	const title = exampleTitle(intl, meta.id, meta.title)

	const widthResize = usePanelResize({
		side: rtl ? 'right' : 'left',
		open: true,
		getFloor: frameFloor,
		getCeiling: frameCeiling,
		cursor: 'ew-resize',
		pans: true,
	})

	// The drag on the bottom border sets the height of the viewport. A panel
	// that docks to the top edge grows as the pointer moves down.
	const heightResize = usePanelResize({
		side: 'top',
		open: true,
		getFloor: viewportFloor,
		getCeiling: viewportCeiling,
		cursor: 'ns-resize',
		pans: true,
	})

	const widthPointer = useSplitterPointer(widthResize)

	const heightPointer = useSplitterPointer(heightResize)

	// The instance area, as state, so the size readout observes it once it exists.
	const [area, setArea] = useState<HTMLDivElement | null>(null)

	const areaRef = useComposedRefs<HTMLDivElement>(setArea, viewport ? heightResize.ref : undefined)

	const pressed =
		widthResize.handleProps['data-dragging'] !== undefined ||
		heightResize.handleProps['data-dragging'] !== undefined

	const resizing =
		widthPointer['data-resizing'] !== undefined || heightPointer['data-resizing'] !== undefined

	// A splitter that has the keyboard focus. The size shows while it has the
	// focus, as it shows during a drag, so a keyboard reader sees the size too.
	// A press focuses the splitter without the ring, so a key on the splitter
	// also sets the keyboard focus, and the arrow keys after a drag show the size.
	const [keyFocus, setKeyFocus] = useState(false)

	const { size, readout } = useFrameReadout(area, { pressed, resizing }, keyFocus)

	const remounter = useRemount(remount, meta.files, area)

	const instance = <Fragment key={remounter.key}>{children}</Fragment>

	// "Show code" comes after the Actions in the Tab order, so it gets the focus of Clear.
	const showCodeRef = useRef<HTMLButtonElement>(null)

	const splitterFocus = {
		onFocus: (event: FocusEvent<HTMLElement>) =>
			setKeyFocus(event.currentTarget.matches(':focus-visible')),
		onBlur: () => setKeyFocus(false),
		onKeyDown: () => setKeyFocus(true),
	}

	return (
		<>
			<Flex gap="md" direction="col" align="start">
				<div className="relative w-full">
					<Heading level={2} id={meta.id}>
						<HashAnchor to={meta.id}>{title}</HashAnchor>
					</Heading>
					{titleSuffix && (
						<div className="absolute inset-y-0 end-0 flex items-center">{titleSuffix}</div>
					)}
				</div>
				{actions}
			</Flex>
			<div
				ref={widthResize.ref}
				style={{ width: widthResize.size ?? startWidth }}
				className={
					box === 'ratio'
						? 'relative w-[max(50%,32rem)] min-w-40 max-w-full'
						: 'relative min-w-40 max-w-full'
				}
			>
				<div className={FRAME_BOX}>
					<FrameHeader controls={controls} remount={remount} remounter={remounter} />
					<div className="relative">
						{/* The breakpoint frame has no padding, so its width is the width that its container query reads. */}
						<BreakpointFrame
							ref={areaRef}
							viewport={viewport}
							style={
								viewport && heightResize.size !== null ? { height: heightResize.size } : undefined
							}
							className={viewport ? 'h-[32rem] min-h-40' : undefined}
						>
							{viewport ? (
								// `useToast` in the instance uses a queue of the frame, so its
								// toasts show in the frame and not at the edge of the window.
								<ToastHost>
									<InstanceBox box={box} page={page} viewport>
										{instance}
									</InstanceBox>
								</ToastHost>
							) : (
								<InstanceBox box={box} page={false}>
									{instance}
								</InstanceBox>
							)}
						</BreakpointFrame>
						{viewport && (
							<>
								{/* A window splitter across the bottom border of the area, as the
								    width splitter is across the end border. */}
								<Splitter
									ref={holdTouchScroll}
									data-slot="example-resize-height"
									label={intl.formatMessage(messages.resizeHeight)}
									orientation="horizontal"
									{...heightResize.splitterProps}
									valueText={
										size ? intl.formatMessage(pixelsMessage, { pixels: size.height }) : undefined
									}
									{...splitterFocus}
									{...heightPointer}
									className={cn(
										'peer absolute inset-x-0 -bottom-3 z-10 m-0 h-6 cursor-ns-resize select-none',
										hannou.drag.vertical,
										HEIGHT_GRIP,
										sen.grip,
										sen.focus.ring,
									)}
								/>
								{/* The bottom border shows as active while the pointer is on the
								    splitter, or while the splitter is resizing. */}
								<div className="pointer-events-none absolute inset-x-0 top-full z-10 h-px peer-hover:bg-zinc-400 peer-data-resizing:bg-zinc-400 dark:peer-hover:bg-zinc-600 dark:peer-data-resizing:bg-zinc-600" />
							</>
						)}
					</div>
					<ExampleActions files={meta.files} always={showActions} returnFocusTo={showCodeRef} />
					<ShowCode meta={meta} print={print} triggerRef={showCodeRef} />
				</div>
				{/* A window splitter across the end border. It is the tab stop, and the
				    arrow keys resize the frame, so a keyboard reader can resize it too
				    (WCAG 2.1.1). It comes after the box, so the Tab order reaches it
				    after the content that it sizes. */}
				<Splitter
					ref={holdTouchScroll}
					data-slot="example-resize"
					label={intl.formatMessage(messages.resizeWidth)}
					orientation="vertical"
					{...widthResize.splitterProps}
					valueText={size ? intl.formatMessage(pixelsMessage, { pixels: size.width }) : undefined}
					{...splitterFocus}
					{...widthPointer}
					className={cn(
						'absolute inset-y-0 -end-3 z-10 m-0 w-6 cursor-ew-resize select-none',
						hannou.drag.horizontal,
						WIDTH_GRIP,
						sen.grip,
						sen.focus.ring,
					)}
				/>
				{readout && <FrameSize size={readout} />}
			</div>
		</>
	)
}

/**
 * A {@link Frame} that hydrates on its own ({@link ExampleIsland}). A page
 * that wraps its example uses it, with the meta of the example ({@link getMeta}).
 */
export function ExampleFrame(props: FrameProps) {
	return (
		<ExampleIsland>
			<Frame {...props} />
		</ExampleIsland>
	)
}

/**
 * One static example: the default export of an example module, as it is.
 * "Show code" shows the file of the module.
 *
 * An example that a reader drives, such as a form that loads or a chart with
 * a legend at each edge, takes the value as a prop, and `controls` gives a
 * control for each such prop. The controls are in the header line over the
 * instance, and not in the code of the example (CONVENTIONS.md §13.15). A
 * boolean prop gets a switch. Each other prop gets a picker of its options.
 * The instance starts with the `start` of each control.
 *
 * @example
 * import Form from './form.tsx'
 *
 * <Example of={Form} controls={{ loading: { label: 'Loading', start: true } }} />
 */
export function Example<P extends object>({
	of: Of,
	controls,
	...options
}: FrameOptions &
	/** `controls` gives a control for each prop of the example, in the header line over the instance. */
	ControlledBy<P>) {
	const demo = useDemoControls(controls)

	return (
		<ExampleFrame meta={getMeta(Of)} {...options} controls={demo.nodes}>
			<Of {...demo.values} />
		</ExampleFrame>
	)
}
