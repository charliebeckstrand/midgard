import type { Remount } from '../kit/example/example-remount.tsx'
import type { Literal } from './api.ts'

// The form of a `page.ts`. Each folder of a page or a tab in `pages/` has one.
// The docs plugin runs it in Node and gives the browser only the model that it
// makes (`page-model.ts`). So a `page.ts` holds data, and imports no React.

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

/**
 * The options of the frame of an example. A page gives its options to each of
 * its examples and of its tabs, so a new example of a page cannot leave out one
 * that they all need, such as `viewport`. An example can override them.
 */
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

/** A value that JSON holds, so that the model goes from Node to the browser. */
type Json = Literal | null | readonly Json[] | { readonly [key: string]: Json }

/** One option of a control. */
export type ControlOption = {
	value: Json
	label: string
	/** The language of the label, for an option that names a language in that language. */
	lang?: string
	/** Shows the label as code, such as a component name, which is the same in each language. */
	code?: boolean
}

/** A control that sets one prop of an example: a picker of its `options`, or a switch with none. */
export type Control = { label: string; start: Json; options?: readonly ControlOption[] }

/** The controls of an example, by the prop of the example that each one sets. */
export type Controls = { readonly [prop: string]: Control }

/** The props of a module that wraps an instance. */
type WrapProps = { readonly [prop: string]: Json }

/** An example with options. A name alone is an example with none. */
export type ExampleSource = FrameOptions & {
	/** The name of the file of the example, such as `with-icon`. */
	file: string
	/**
	 * The controls that the reader drives the example with, one for each prop of
	 * the example. They are in the header line over the instance, and not in the
	 * code of the example (CONVENTIONS.md §13.15).
	 */
	controls?: Controls
	/**
	 * A module of the folder that wraps the instance in a box that "Show code"
	 * does not show, such as the edge and the height that an app gives a sidebar.
	 */
	wrap?: string | readonly [file: string, props: WrapProps]
}

/** The `min` and the `max` of a number field. */
export type FieldRange = { min?: number; max?: number }

/** What a page tells about the fields of its playground. */
export type FieldOptions = {
	/**
	 * The component whose props get the fields. The default is the component of
	 * the page (`playground-source.ts`). Give it for a page whose props are on a
	 * part, such as `DialogPanel`. The states of the page show on it too.
	 */
	component?: string
	/** The props that get no field. */
	omit?: readonly string[]
	/**
	 * The values of the field of a prop, in order, in the place of the values
	 * from the API data. A prop whose type is not a union of literals, such as
	 * a preset or a number, gets a field from them.
	 */
	values?: { readonly [prop: string]: readonly Literal[] }
	/**
	 * More props that get a field. A string, a number, or a node, which takes
	 * text, gets a text field or a number field. Use it for a prop that a reader
	 * changes to see the result, such as a title or a `value`. `Part.prop` gives
	 * a field to a prop of a part, such as `TabContents.animate`.
	 */
	add?: readonly string[]
	/**
	 * The `min` and the `max` of the number field of a prop. Each value here
	 * replaces the value from the `@minimum` or the `@maximum` tag of the prop.
	 * Use it for a range that is not a limit of the component, such as a minimum
	 * that leaves a value to an example.
	 */
	ranges?: { readonly [prop: string]: FieldRange }
}

/**
 * The page of a folder, or a tab of it. It shows its playground first, and its
 * API reference last. The folder and the API data give the rest: the title of
 * each example, each state with a file, and Disabled and Read-only when the
 * component takes the prop (`page-model.ts`).
 *
 * A `page.ts` that reads other files, such as the barrels of `ui`, exports a
 * function that gives the page. The plugin calls it again after an edit to one
 * of them.
 *
 * @example
 * export default {
 * 	examples: ['with-icon', 'icon-only', 'as-link'],
 * } satisfies PageSource
 */
export type PageSource = FrameOptions & {
	/** The name of the page, when the name of its folder does not give it, such as `UIProvider`. */
	name?: string
	/** The barrel of the API reference, when it is not the folder of the page, such as `primitives/reveal`. */
	api?: string
	/** The names of the tabs. The first is this page, and each other one is a folder in it. */
	tabs?: readonly string[]
	/** The options of the playground. A folder with a `playground.tsx` has a playground with none. */
	playground?: FrameOptions & FieldOptions
	/**
	 * The files of the features, in the order of the page. Each state goes after
	 * them, in the order of CONVENTIONS.md §13.14, with no line here. List a state
	 * only to give it options.
	 */
	examples?: readonly (string | ExampleSource)[]
	/** A module of the folder that wraps the examples of the page. */
	wrap?: string
}
