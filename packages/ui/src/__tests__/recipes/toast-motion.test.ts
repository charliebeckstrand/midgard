// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { k as panel } from '../../recipes/kata/panel'
import { k as toast } from '../../recipes/kata/toast'

describe('the motion of a toast', () => {
	it('slides in on the motion of an overlay panel, such as a Drawer', () => {
		expect(toast.motion).toBe(panel.motion)
	})

	it('leaves in the time of a panel that fades', () => {
		expect(toast.dismiss.duration * 1000).toBe(panel.motion.fade)
	})
})
