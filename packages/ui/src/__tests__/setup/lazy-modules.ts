import { loadLazyModules } from '../helpers/lazy-modules'

// The lazy modules of `helpers/lazy-modules.ts` load before the cases of each
// file. The `unit` and `docs` projects run this file as a setup file. In the
// `integration` project, each file whose imports reach a loader of these
// modules imports this file itself (`preload-boundary.test.ts`).
//
// The load is a top-level await, not a `beforeAll`. It is an import, and an
// import has no time limit. A hook has the hook limit, and the first file of a
// worker pays for the first load. In the compiled run
// (`vitest.compiler.config.ts`), each module of that load goes through Babel and
// the React Compiler first. On a cold module cache and a busy CI runner, the
// load of the query builder took more than the hook limit of CI. The first file
// of the worker then failed before its first case.
//
// In `unit` and `docs`, the load runs after `module-mocks.ts`, so the modules
// load against its doubles. These two projects mock only through
// `module-mocks.ts`. A file of `integration` mocks modules of its own, and a
// setup file runs before the mocks of the file, so a load in a setup file binds
// the real module. A test file runs its `vi.mock` calls before its imports, so
// the import of this file in the test file binds the doubles. An example is the
// `Segment` double of `query-builder-render.test.tsx`. The import comes after
// the other imports of the file, because a mock factory can read a binding of
// those imports, such as the `memo` of `calendar-day-cell-render.test.tsx`.
await loadLazyModules()
