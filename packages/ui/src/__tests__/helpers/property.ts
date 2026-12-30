import { crc32 } from 'node:zlib'
import { test as base, fc } from '@fast-check/vitest'
import { TestRunner, inject } from 'vitest'

/**
 * A signed 32-bit seed for fast-check. The full name of the suite starts with
 * the file path relative to the project. Thus a shard, a filter or a different
 * checkout directory does not change the examples of a property.
 */
export function propertySeed(run: number, suite: string, name: string): number {
	return crc32(JSON.stringify([run, suite, name])) | 0
}

// The adapter puts the hooks before the local plugins. A hook can fail
// before the local guard runs. In that case fast-check tries smaller inputs,
// so a guard must also run before the hooks. The store is per property run.
const abortKey = Symbol('Vitest abort signal')

function guard<T>(store: fc.PluginStore): fc.PluginInstance<T> {
	return {
		decorateRun: (run) => {
			const signal = store.get<AbortSignal>(abortKey)

			// Leave properties outside this helper alone.
			if (!signal) return run

			return (value) => (signal.aborted ? new fc.PreconditionFailure(true) : run(value))
		},
	}
}

fc.installGlobalPlugin((_: number, store: fc.PluginStore) => guard(store), 'pre')

/** Gives both guards the signal of the test that started the run. */
export function untilAbort(signal: () => AbortSignal | undefined): fc.UniversalPlugin {
	return (_, store) => {
		store.set(abortKey, signal())

		return guard(store)
	}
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

		// The adapter runs the async test hooks between examples. Vitest can
		// time out during a hook. Capture the signal once, before another
		// test becomes the current test on this worker.
		base.prop(arbitraries, {
			...options,
			seed,
			plugins: [
				untilAbort(() => TestRunner.getCurrentTest()?.context.signal),
				...(options?.plugins ?? []),
			],
		})(name, property, timeout)
	},
}
