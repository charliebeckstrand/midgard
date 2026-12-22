import { describe, expectTypeOf, it } from 'vitest'
import type { ToastData, ToastInput } from '../../components/toast/types'

describe('ToastInput', () => {
	it('takes none of the fields that the provider owns', () => {
		type Owned = Extract<keyof ToastData, 'dismissed' | 'revision' | 'item'>

		expectTypeOf<Extract<keyof ToastInput, Owned>>().toBeNever()
	})
})
