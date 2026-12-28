import { useMediaQuery } from 'ui/hooks'

/** Whether the screen is as wide as the `md` step, where the drawer of a record puts its parts side by side. */
export function useIsWide(): boolean {
	return useMediaQuery('(min-width: 48rem)')
}
