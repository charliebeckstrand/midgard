import type { FrameProps } from '../../docs/kit/example/example.tsx'
import { createLazyModule } from '../../utilities/lazy-module.ts'

/** The props of a `Frame` of the docs whose code never loads, for a case on the frame. */
export const FRAME = {
	id: 'basic',
	title: 'Basic',
	file: 'basic',
	files: ['basic.tsx'],
	code: createLazyModule(() => new Promise(() => {})),
} satisfies Omit<FrameProps, 'children'>
