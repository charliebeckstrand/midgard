import { act } from '@testing-library/react'
import { track } from './act-scopes'

export { settleAct } from './act-scopes'

/** Runs async work in act and keeps its promise until the work settles. */
export async function trackedAct<T>(run: () => Promise<T>): Promise<T> {
	return track(act(run))
}
