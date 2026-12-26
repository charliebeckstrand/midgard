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

Kiso holds one folder or file for each token family, and the header of each family gives its keys.
[`src/recipes/kiso/README.md`](../src/recipes/kiso/README.md) lists each family and its concern.

## Kumi: groups

A group holds slots, axes, and defaults in the shape of a unit.
A unit kata that `extends` a group merges its own over them.
[`src/recipes/kumi/README.md`](../src/recipes/kumi/README.md) lists each group and its units.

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
| `extendedColors` / `PaletteColor` *(type)* | The opt-in extended set (`rose` · `violet` · `sky` · `orange`), and the union of standard plus extended. |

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
