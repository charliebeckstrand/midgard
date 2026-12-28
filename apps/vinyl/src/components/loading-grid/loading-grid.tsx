import type { LoadingProps } from 'ui/loading'
import { Loading } from 'ui/loading'

/** Props for {@link LoadingGrid}. */
export type LoadingGridProps = Omit<LoadingProps, 'variant' | 'color'>

/** The loader of the app: a grid of cells that pulse in the Aurora colors. */
export function LoadingGrid(props: LoadingGridProps) {
	return <Loading variant="grid" color="aurora" {...props} />
}
