# Plot

> **Quick-glance index of `src/plot/`.**
> The internal parts that the chart and the map share.
> The folder has no barrel and no package export, so a caller imports each part from the file that declares it (CONVENTIONS §9.3).

A part that the chart and the map both read lives here, so neither module reads the other.

The map never imports the chart, and the chart imports the map only in the choropleth, which is a chart that draws a map.
[`plot-boundary.test.ts`](../src/__tests__/boundary/plot-boundary.test.ts) holds the rule, and a type import counts.

`plot` reads `core`, `utilities`, `types`, `hooks`, `primitives`, the `kata` of `recipes`, and `components`.
Only `modules` reads `plot`.

A public type that lives here, such as `ChartPress` or `ChartLegendPlacement`, keeps its name, and the barrel of `ui/modules/chart` exports it.

| Part | Files |
|---|---|
| Press | `press.ts`: the press that picks an item, and the click handler of an item. |
| Points | `coords.ts`: a point, the rounding of a coordinate, and the compare of two points. |
| Size | `tier.ts`: the spark and compact lines that a plot reads before its frame sizes it. |
| Color | `color/paint.ts` and `color/palette.ts`: the categorical paint and the palette order. |
| Readout | `readout-card.tsx`: the readout swatch, the ink of a key that keeps its hue under forced colors, and the readout card. |
| Frame | `plot-box.tsx`, `use-plot-frame.ts`, `use-plot-sweep.ts`, and `context.ts`: the plot box, the size of the drawing, the wash sweep, and the menu of the frame. |
| Keyboard | `use-plot-tab-stop.ts` and `use-plot-pick-speech.ts`: how Escape leaves the plot, and what the cursor speaks when a pick selects a stop or clears it. |
| Legend | `legend/`: the legend schema, the range legend, the legend switch, and its emphasis and toolbar. |
| Messages | `messages.ts`: the name of the legend and of the color scale bar. |
| Constants | `constants.ts`: the gap of a readout and the opacity of an area wash. |

`use-plot-frame.ts` also declares the types that the signature of `usePlotFrame` names.

| Type | Summary |
|---|---|
| `FrameSizing` | The height policy of a frame: `fixed`, `aspect`, `aspect-fill`, `fill`, or `content`. |
| `FrameReserve` | How a width-derived frame reserves its height through CSS. |
| `FrameStep` | The margins of a `content` frame from a pixel width and up. |
| `PlotFrameRef` | The measuring handle of the hook: a callback ref that is also readable through `.current`. |
