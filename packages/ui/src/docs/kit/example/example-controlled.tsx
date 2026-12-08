import type { ComponentType } from 'react'
import type { FrameOptions } from './example.tsx'
import { ExampleFrame, getMeta } from './example.tsx'
import { logsEachLoad } from './example-action-log.ts'

/**
 * The Controlled example of a page: the default export of its
 * `controlled.tsx`, with its Actions under the instance. The Actions show
 * each call of a callback of the example on each load, and not only under
 * `?debug`, so they show the state as the reader changes it. Before the first
 * call, they show `None`. The example thus shows no readout of its own value.
 *
 * It throws for an example from any other file, because only the calls of a
 * `controlled.tsx` go to the Actions on each load.
 *
 * @example
 * import Controlled from './controlled.tsx'
 *
 * <ExampleControlled of={Controlled} />
 */
export function ExampleControlled({
	of: Of,
	...options
}: FrameOptions & {
	of: ComponentType
}) {
	const meta = getMeta(Of)

	const [file = ''] = meta.files

	if (!logsEachLoad(file))
		throw new Error(`docs: ExampleControlled shows a controlled.tsx, not ${file}`)

	return (
		<ExampleFrame meta={meta} showActions {...options}>
			<Of />
		</ExampleFrame>
	)
}
