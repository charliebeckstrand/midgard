// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { holeScale } from '../../modules/chart/engine/chart-hole'
import { FLOAT } from '../helpers/geometry/tolerance'

describe('holeScale', () => {
	it('keeps the size of content that fits the hole', () => {
		expect(holeScale({ width: 60, height: 40 }, 50, 'disc')).toBe(1)
	})

	it('scales a box down until its corners touch the disc', () => {
		// The half diagonal of a 120 by 50 box is 65, so a radius of 39 takes 0.6.
		expect(holeScale({ width: 120, height: 50 }, 39, 'disc')).toBeNear(0.6, FLOAT)
	})

	it('fits a box on the base of a half disc by its top corners', () => {
		// The top corners of a 120 by 25 box are 65 from the middle of the base.
		expect(holeScale({ width: 120, height: 25 }, 39, 'half-disc')).toBeNear(0.6, FLOAT)
	})

	it('keeps the size of an empty box', () => {
		expect(holeScale({ width: 0, height: 0 }, 10, 'disc')).toBe(1)
	})

	it('gives no scale for a hole with no room', () => {
		expect(holeScale({ width: 20, height: 10 }, -4, 'disc')).toBe(0)
	})
})
