import { loadLazyModules } from '../helpers/lazy-modules'

// The `unit` and `docs` projects load the lazy modules of
// `helpers/lazy-modules.ts` before each file.
//
// The load is a top-level await, not a `beforeAll`. It is an import, and an
// import has no time limit. A hook has the hook limit, and the first file of a
// worker pays for the first load. In the compiled run
// (`vitest.compiler.config.ts`), each module of that load goes through Babel and
// the React Compiler first. On a cold module cache and a busy CI runner, the
// load of the query builder took more than the 15 s hook limit of CI, and the
// first file of the worker failed before its first case.
//
// The load runs after `module-mocks.ts`, so the modules load against its
// doubles. These two projects mock only through `module-mocks.ts`. The
// `integration` project mocks modules in each file, and a setup file runs
// before the mocks of the file. Thus that project loads in a hook
// (`setup/lazy-modules-hook.ts`).
await loadLazyModules()
