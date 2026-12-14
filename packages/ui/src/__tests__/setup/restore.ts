import { afterEach } from 'vitest'
import { restoreTestState } from '../helpers/restore-test-state'

// The node projects (`pure` and `geometry`) run no jsdom setup, so this hook
// restores the spies, the stubs, and the clock for them after each test.
afterEach(restoreTestState)
