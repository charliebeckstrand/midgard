'use client'

import { k } from '../../recipes/kata/code'
import { CopyButton } from '../copy-button'

/**
 * The CopyButton of a `CodeBlock`, in a box of one code line. It copies
 * `text`. The CopyButton shows and announces a refused write itself.
 *
 * @internal
 */
export function CodeBlockCopy({ text }: { text: string }) {
	const slots = k()

	return (
		<div className={slots.block.copy.line}>
			<CopyButton text={text} size="sm" className={slots.block.copy.button} />
		</div>
	)
}
