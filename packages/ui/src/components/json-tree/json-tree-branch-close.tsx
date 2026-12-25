import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/json-tree'

type JsonTreeBranchCloseProps = {
	isArray: boolean
	/** The node path of the branch. The copy of the tree finds the value of the branch by it. */
	path: string
}

export function JsonTreeBranchClose({ isArray, path }: JsonTreeBranchCloseProps) {
	return (
		<div
			data-slot="json-close"
			data-path={path}
			aria-hidden="true"
			className={cn(k().row, k().punctuation)}
		>
			<span className={k().chevron.spacer} aria-hidden="true" />
			{isArray ? ']' : '}'}
		</div>
	)
}
