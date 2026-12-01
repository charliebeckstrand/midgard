# Recipes

> **Quick-glance index of the recipe (design) layer.**
> The internal design layer: Kiso (tokens), Kumi (groups), and Kata (per-unit).
> A unit reaches it through its own kata.
> The in-tree READMEs give the architecture and the rules.

## Layers

| Layer | Role | Summary |
|---|---|---|
| **Kiso** 基礎 | Data | The token families: Tailwind class fragments with no recipe engine. Kumi and kata read them through the barrel. |
| **Kumi** 組 | Groups | The shared structure of a family of units, declared with `defineGroup`. A unit kata `extends` a group. Reads kiso. |
| **Kata** 型 | Application | Per-unit recipe, 1:1 with a component, a primitive, a structure unit, a module part, or a layout. The single curated surface a unit reads. |

Dependencies point one way: `kata → kumi → kiso`, and `kata → kiso`.
See [`src/recipes/README.md`](../src/recipes/README.md).

## Kiso: families

One folder or file for each family; the header of each family gives its keys.
Full tables in [`src/recipes/kiso/README.md`](../src/recipes/kiso/README.md).

| Family | Concern |
|---|---|
| `dan` 段 | Density ramps: each stepped `density-*` class that writes a value for each step, nested under the unit that reads it (`space.box.bottom`). |
| `iro` 色 | The color tokens of the kata: the chromatic `palette` and its `extended` and `hover` forms, the intent text, the `match` wash, and the `on.wash` rung. |
| `ji` 字 | Typography: the fixed size scale. |
| `narabi` 並び | Sibling arrangement: field adjacency, icon slot, flex, `fit`, `offcanvas`, `nest`, and the `touch` gaps and pitch. |
| `omote` 面 | Surface fills and chromes (popover, glass, panel), the `checkerboard` pattern, the `rail` of a scroll container, and the hidden `scrollbar`. |
| `hannou` 反応 | Interaction feedback: `disabled`, `busy`, `fg`, `cursor`, `grab`, `press`, `active`, `turn`, and the `tint` washes. |
| `sen` 線 | Borders, rings, dividers, focus indicators, the resize grip, and forced-colors safety nets. |
| `shaku` 尺 | Dimension scales per surface (`icon`, `panel`, `mark`). |
| `ugoki` 動き | Motion: tempo primitives, the spring vocabulary, the data-viz mark family, CSS transitions, and Framer Motion enter/exit configs. |
| `kasane` 重ね | The signature 4-layer chrome stack, its `softLayers` form for a soft control, and the `rounded` scale. |
| `kokkaku` 骨格 | The skeleton form of each unit: the dimensions of its placeholders, with no chrome, variant, or color. |
| `zu` 図 | Data-viz substrate: the categorical series `palette`, the `ink`, the readout `touch` posture, and the `meter` and `marker` shades. |
| `sou` 層 | App-level stacking order: the ordered rung ladder (`overlay` / `float` / `lens` / `toast`) every portaled surface lands on. |
| `tsunagi` 繋ぎ | Group-join class fragments, keyed on the DOM position of each child of the group. |

## Kumi: groups

A group holds slots, axes, and defaults in the shape of a unit.
A unit kata that `extends` a group merges its own over them.
Full contract in [`src/recipes/kumi/README.md`](../src/recipes/kumi/README.md).

| Group | Units |
|---|---|
| `control` | The `multiline`, `input`, and `trigger` groups |
| `multiline` (extends `control`) | `textarea`, `wysiwyg` |
| `input` (extends `control`) | `input`, the `input` unit of `file-upload`. NumberInput renders an `Input`, so it gets the group through it. |
| `trigger` (extends `control`) | The `list` and `picker` groups |
| `list` (extends `trigger`) | `listbox`, `combobox`, `chat-prompt` |
| `picker` (extends `trigger`) | `date-picker`, `color-picker` |
| `check` | `checkbox`, `radio` |
| `slider` | `slider`, `slider-range` |
| `panel` | `dialog`, `drawer`, `sheet`, `panel` |
| `item` | `option`, the `item` units of `menu` and `command-palette` |
| `nav` | The `item` units of `nav` and `sidebar` |

## Kata: shape

Every kata exports its runtime surface as `k`, plus its `scale` when it has one.
[`src/recipes/kata/README.md`](../src/recipes/kata/README.md) gives the shapes of `k`, the key-name rules, and the `@defaultValue` rule for variant types that `default-value-boundary.test.ts` gates.

## Recipe engine

The substrate that kumi and kata call, in [`src/core/recipe/`](../src/core/recipe).
**Internal**: imported by `kumi` and `kata` via relative path, and not on the `ui/core` barrel.

| Export | Summary |
|---|---|
| `defineRecipe` | The recipe primitive in `engine/recipe.ts`: the callable recipe of one slot. `core/recipe` does not export it, so a kata builds each recipe through `defineKata`. |
| `defineKata` | Builds the recipe of a unit: the root slot `base` and the child `slots`, with one set of props and defaults. `k.bare` is the output with no classes. |
| `defineGroup` | Declares a group: a config in the shape of a unit, and its extras, which a unit kata `extends`. A group can extend a group. |
| `definePalette` | Declares the variant × color matrix of a recipe from one or more matrices, such as the `palette` and the `hover` of iro. The cells of the same variant and color join in order. The engine derives the `color` axis from the keys. |
| `mode` | Fuses a colocated light (`hiru`) and dark (`yoru`) value into the flat `string[]` the engine consumes. |
| `VariantProps` *(type)* | Extracts the prop shape from a recipe or a kata; used to type the consumer-facing `<Name>Variants` export. |
| `colors` / `Color` *(type)* | The standard palette color set: `zinc` · `red` · `amber` · `green` · `blue`. |
| `extendedColors` / `PaletteColor` *(type)* | The opt-in extended set (`rose` · `violet` · `sky`), and the union of standard plus extended. |

## Barrel surface

The barrel re-exports the substrate types, so a consumer derives a prop union without reaching through its kata.
It also re-exports `Color` from the engine table above.

| Type | Summary |
|---|---|
| `Ma` | Name of a stop of the spacing scale: the gap scale and the padding scale of `dan`. |

## Boundary

Cross-layer value imports are illegal.
Boundary tests and lint rules pin the rule.
The full list lives in [`src/recipes/README.md`](../src/recipes/README.md#3-boundary).

---

**See also:** [`COMPONENTS.md`](COMPONENTS.md) · [`CORE.md`](CORE.md) · [`../REFERENCE.md`](../REFERENCE.md) · [`recipes`](../src/recipes/README.md).
Keep this current per [`CONVENTIONS.md` §12](../../../CONVENTIONS.md).
