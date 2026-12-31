import { act } from '@testing-library/react'
import { beforeAll } from 'vitest'
import { settleAct, track } from './act-scopes'

export { settleAct }

/** A file can render in beforeAll before its first beforeEach runs. */
export function waitForPreviousFile(): void {
	beforeAll(settleAct)
}

/** Runs async work in act and keeps its promise until the work settles. */
export async function trackedAct<T>(run: () => Promise<T>): Promise<T> {
	return track(act(run))
}
