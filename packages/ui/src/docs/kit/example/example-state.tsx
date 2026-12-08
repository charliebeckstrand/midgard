import type { ComponentType } from 'react'
import { getOrCompute } from '../../../utilities/get-or-compute.ts'
import type { ExampleMeta } from '../../plugin/examples.ts'
import { humanize } from '../humanize.ts'
import type { ExampleStateProp } from '../names.ts'
import { PLAYGROUND, STATE_IDS } from '../names.ts'
import type { FrameOptions } from './example.tsx'
import { ExampleFrame, getMeta } from './example.tsx'
import { printCode } from './example-playground.tsx'

/** Each key of each member of the union `T`, where `keyof T` gives only the keys that each member has. */
type KeyOfUnion<T> = T extends unknown ? keyof T : never

// The meta of each state of a playground, by the meta of the playground. A
// frame keeps one meta for each state, so the code module of the playground
// loads one time for the playground and its states.
const stateMetas = new WeakMap<ExampleMeta, Map<ExampleStateProp, ExampleMeta>>()

/**
 * The meta of the state `state` of the playground of `meta`: the id and the
 * title of the state, with the code of the playground. It lists no files, so
 * the frame shows no Actions. The instance has the file of the playground, and
 * the Actions of that file would also show the calls of the playground.
 */
function getStateMeta(meta: ExampleMeta, state: ExampleStateProp): ExampleMeta {
	const id = STATE_IDS[state]

	return getOrCompute(
		getOrCompute(stateMetas, meta, () => new Map()),
		state,
		() => ({
			...meta,
			id,
			title: humanize(id),
			files: [],
		}),
	)
}

/**
 * An example of one state of a component: the playground of the page, with the
 * prop of the state set to `true`. The title and the anchor come from the
 * state: `disabled` gives "Disabled" and `#disabled`, `readOnly` gives "Read
 * only" and `#read-only`, and `animate` gives "Animated" and `#animated`.
 * These are the file names of a written example of the state, so the order of
 * the page is the same (CONVENTIONS.md §13.14). The frame of `animate` has a
 * Replay button, which mounts the instance again, so the animation plays again.
 * "Show code" shows the code of the playground, with the prop as an attribute
 * where the playground prints it.
 *
 * Write a state as an example file when one prop on the instance of the
 * playground does not show it, such as a list that must reorder.
 * Also write it when the instance is a landmark with a name, such as a board
 * with an `aria-label`, because two landmarks of a page cannot have the same
 * name.
 *
 * It throws for a component that is not the default export of a
 * `playground.tsx` that spreads its props onto a component.
 *
 * @example
 * import SelectPlayground from './playground.tsx'
 *
 * <ExampleState of={SelectPlayground} state="disabled" />
 * <ExampleState of={SelectPlayground} state="readOnly" />
 * <ExampleState of={ChartPlayground} state="animate" />
 */
export function ExampleState<P extends object>({
	of,
	state,
	...options
}: FrameOptions & {
	/** The default export of the playground module of the page. */
	of: ComponentType<P>
	/**
	 * The boolean prop that sets the state. A member of the props of the
	 * playground takes it, as the button of a `Button` takes `disabled` and its
	 * link does not.
	 */
	state: ExampleStateProp & KeyOfUnion<P>
}) {
	const meta = getMeta(of)

	if (meta.id !== PLAYGROUND || meta.component === undefined) {
		throw new Error(`docs: ExampleState shows a playground, not ${meta.files[0] ?? meta.id}`)
	}

	// The playground types its props as the props of its component, and the
	// state is one of them.
	const Instance = of as ComponentType<{ [prop: string]: boolean }>

	const props = { [state]: true }

	return (
		<ExampleFrame
			meta={getStateMeta(meta, state)}
			print={(code) => printCode(code, props)}
			remount={state === 'animate' ? 'replay' : undefined}
			{...options}
		>
			<Instance {...props} />
		</ExampleFrame>
	)
}
