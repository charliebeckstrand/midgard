import { crc32 } from 'node:zlib'
import { test as base } from '@fast-check/vitest'
import { TestRunner, inject } from 'vitest'

/**
 * A signed 32-bit seed for fast-check. The full name of the suite starts with
 * the file path relative to the project. Thus a shard, a filter or a different
 * checkout directory does not change the examples of a property.
 */
export function propertySeed(run: number, suite: string, name: string): number {
	return crc32(JSON.stringify([run, suite, name])) | 0
}

/**
 * The adapter chooses its seed at collection, before a test hook can set it.
 * Give each property its own seed from the run unless it sets one itself.
 */
export const test: Pick<typeof base, 'prop'> = {
	prop: (arbitraries, options) => (name, property, timeout) => {
		const { suite, file } = TestRunner.getCurrentSuite()
		const seed =
			options?.seed ?? propertySeed(inject('propertySeed'), suite?.fullName ?? file.name, name)

		base.prop(arbitraries, { ...options, seed })(name, property, timeout)
	},
}
