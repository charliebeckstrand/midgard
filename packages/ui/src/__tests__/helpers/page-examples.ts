import { STATE_IDS } from '../../docs/kit/names.ts'

// The examples that a page or a tab module of the docs lists, from its source.
// `demo-order-boundary.test.ts` reads their order, and
// `state-presence-boundary.test.ts` reads the states that they show.

/** An example of a page: its frame, such as `ExampleControlled`, and its name. */
export type PageExample = {
	frame: string
	/**
	 * The file name of the example, such as `controlled`. For an `ExampleState`,
	 * it is the file name of its state, such as `read-only` for `readOnly`
	 * (`STATE_IDS`), so a derived state reads as a written one.
	 */
	name: string
	/** The component that an `ExampleState` names, when it names one. */
	component?: string
}

// An import of an example from its folder, such as `import Controlled from './controlled.tsx'`.
const IMPORT = /^import (\w+) from '\.\/([\w-]+)\.tsx'$/gm

// An example of the page, such as `<ExampleControlled of={Controlled} />`, with
// the frame and the attributes of the example.
const EXAMPLE = /<(Example(?:Controlled|State)?)\b([^>]*)>/g

// The `of` of an example, and the `state` and the `component` of an `ExampleState`.
const OF = /\bof=\{(\w+)\}/

const STATE = /\bstate="(\w+)"/

const COMPONENT = /\bcomponent="(\w+)"/

/** The frame and the name of each example of the page module `content`, in the order of the page. */
export function readExamples(content: string): PageExample[] {
	const files = new Map<string, string>()

	for (const [, name, file] of content.matchAll(IMPORT)) if (name && file) files.set(name, file)

	return [...content.matchAll(EXAMPLE)].flatMap(([, frame = '', attributes = '']) => {
		const of = OF.exec(attributes)?.[1]

		if (of === undefined) return []

		if (frame !== 'ExampleState') return [{ frame, name: files.get(of) ?? of }]

		const state = STATE.exec(attributes)?.[1]

		const id = state === undefined ? undefined : STATE_IDS[state as keyof typeof STATE_IDS]

		if (id === undefined) throw new Error(`docs: an ExampleState of ${of} has no known state`)

		return [{ frame, name: id, component: COMPONENT.exec(attributes)?.[1] }]
	})
}
