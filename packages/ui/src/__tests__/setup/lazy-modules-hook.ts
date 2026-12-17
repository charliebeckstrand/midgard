import { beforeAll } from 'vitest'
import { loadLazyModules } from '../helpers/lazy-modules'

// The `integration` project loads the lazy modules of `helpers/lazy-modules.ts`
// before each file, in a hook. A file of this project mocks modules of its
// own, and a mock can reach a lazy module. A setup file runs before the mocks of
// the file, so a load in a setup file binds the real module. A hook runs after
// them. An example is the `Segment` double of `query-builder-render.test.tsx`:
// with a load in a setup file, the query builder rendered the real `Segment`,
// and each case of the file failed.
//
// The hook has the hook limit, as the load of `setup/lazy-modules.ts` had
// before. This project runs in a group after `unit` (`groupOrder`), and each
// shard of a run holds files of `unit`. The load of `unit` thus fills the
// module cache first, and this hook reads modules that are already
// transformed.
beforeAll(() => loadLazyModules())
