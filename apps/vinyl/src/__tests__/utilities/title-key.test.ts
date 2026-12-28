import { expect, it } from 'vitest'
import { titleKey } from '../../utilities/title-key'

it.each([
	["What's Going On", 'What’s Going On'],
	['Simon & Garfunkel', 'Simon And Garfunkel'],
	['Homogénic', 'HOMOGENIC'],
	['Sgt. Pepper', ' Sgt Pepper '],
])('takes %j and %j as the same', (one, other) => {
	expect(titleKey(one)).toBe(titleKey(other))
})

it('keeps the letters of each script apart', () => {
	expect(titleKey('風街ろまん')).not.toBe(titleKey('はっぴいえんど'))
})
