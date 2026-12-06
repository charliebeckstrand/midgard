# Chat

## Methodology

[`chat-render.bench.tsx`](../../chat-render.bench.tsx) is a jsdom bench, one directory up.
Its embed scenario mounts a `ChatTranscript` with a `BarChart` on each assistant reply, under the two mount policies of `ChatEmbedProvider`.
No `IntersectionObserver` reports an entry, so `lazy` measures the floor: a reader at the newest reply, with each view scrolled away.
`always` mounts each view in the window of the transcript at once.
The window renders only the rows in the modeled viewport, so `always` mounts about a dozen charts at each size, not one for each reply.

## Findings (2026-11-21, this container)

`pnpm bench src/__benchmarks__/chat-render.bench.tsx --reporter=verbose`, the mean of one run:

| Transcript | `lazy`, none in view | `always` | Ratio |
|---|---|---|---|
| 50 messages | 7.9 ms | 53.0 ms | 6.7× |
| 500 messages | 7.1 ms | 43.0 ms | 6.1× |

The `always` rows have a wide spread (±11% and ±19%), so read the ratio as about six to seven.
The TSDoc of `ChatEmbedRegistry.mount` gives the reason and not the number, because a later change can move the number.
