---
schema_version: 3
template_version: 4
kind: module
id: module:Chart/utilityMarks
authority: draft
archive_reason: null
superseded_by: null
approved_by: null
approved_at: null
owners: [cixzhang]
review_triggers: [public-api, behavior, theming]
verified_by:
  [
    packages/charts/src/marks/band.test.tsx,
    packages/charts/src/marks/errorBar.test.tsx,
    packages/charts/src/marks/marks.test.tsx,
  ]
parent_component: component:Chart
references: [spec:AST-002, spec:AST-115/FR2, architecture:public-component-api]
---

# Utility marks module contract

<!-- path-applicability:v1 -->

```json
{
  "paths": [
    "packages/charts/src/marks/band.tsx",
    "packages/charts/src/marks/errorBar.tsx",
    "packages/charts/src/marks/seriesLink.ts"
  ]
}
```

## Contract at a glance

| Area                    | Contract                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public contract         | `band()` takes an optional `series`: the `line()` definition that the band belongs to. `BandOptions` makes `series` and `color` mutually exclusive. `errorBar()` takes an optional `series`: the `bar()` definition that the error bars belong to.                                                                                                                                                                                                                                                                                                                                   |
| Behavior                | Each render, after palette assignment, the chart finds a linked band's line by identity in that render's `series`. The band paints with the line's base color, by the line's own precedence. After layout, the chart finds a linked error bar's bar the same way, and each whisker paints at the x of that bar's point for its row; the pointer stream and the chart context keep the error bar's own points. A broken link gives today's result (the fallback series color, or the error bar's own x) and one development warning per Chart mount. The band link wins over `color`. |
| End-user impact         | People reading a line with an interval around it see the interval in the line's color, also when the line takes a palette color, the theme or mode changes, or the palette order changes. People reading grouped or grouped-stacked bars see each error bar on its own bar or stack. Palette slots, legend, tooltip, data table, y-domain, opacity, bounds and paint order do not change.                                                                                                                                                                                            |
| Builder impact          | Optional. A caller passes the line definition to `band({series})` instead of copying its color, and the bar definition to `errorBar({series})` so whiskers sit on grouped bars. A band or error bar without `series` is unchanged.                                                                                                                                                                                                                                                                                                                                                   |
| Compatibility/readiness | Source-compatibility break for canary callers that extend `BandOptions` as an interface or merge declarations into it: `BandOptions` is a type alias of a union. An intersection type still composes it. `ErrorBarOptions` gains an optional field (additive). Runtime behavior without `series` is unchanged. The record contracts the band color link and the error-bar position link only.                                                                                                                                                                                        |
| Review checks           | Reject a linked band or error bar that takes a palette slot, legend item, tooltip row or table column; a link that reads a color or position from a definition outside the current render's `series`; an owner that its factory did not build; a band that accepts `series` and `color` together; a linked band painted without its own render; an error bar that copies the bar's group math, links by data key, or offsets its bounds by the stack; an error-bar link that changes the pointer stream or the chart context; a change to paint order through a link.                |
| Governing rules         | DEC-1 and DEC-2 (pending owner approval); `spec:AST-115` FR2 (utility marks take no format); `spec:AST-002`. Context, not basis: `component:Chart` FR4 (draft).                                                                                                                                                                                                                                                                                                                                                                                                                      |

This table is a review projection; the body below is authoritative.

## Intent

A band often shows the uncertainty or range of one line, and an error bar
shows the interval of one bar. This module lets each of them name that series,
so the chart gives the band the line's color and draws the whisker on its bar.
The band link carries color only; the error-bar link carries the x position only.

This record contracts those two links. Other utility-mark behavior
(`referenceLine`, the band's geometry, and the error bar's bounds, color and
caps) stays with `component:Chart` and is uncontracted here.

## Compatibility and migration

- Released default preserved: `yes`; a band or error bar without `series`
  draws as before
- Compatibility class: additive at runtime; `ErrorBarOptions` gains an
  optional field; a source-compatibility break for callers that extend or
  merge into `BandOptions` as an interface
- Migration decision: such a caller uses an intersection type with
  `BandOptions`; declaration merging into it is not supported

Consumer migration instructions belong in consumer docs and release notes.

## Ownership boundary

**Owns**

- The `series` option of `band()` and its exclusion with `color`.
- Which definitions can own a band, and how the chart resolves a band's line
  and the color it paints (FR-B1).
- What the link leaves unchanged (FR-B2).
- The fallback and the development warning for a broken link (FR-B3).
- The `series` option of `errorBar()`, which definitions can own error bars,
  and the x of a linked whisker (FR-E1, FR-E2).
- The fallback and the development warning for a broken error-bar link
  (FR-E3).
- That the error-bar link reaches paint only (FR-E2).

**Does not own / non-goals**

- Palette assignment and series order — owned by `component:Chart`.
- The line's own paint precedence — owned by `line()`.
- Bound values in the tooltip and the data table — a separate accessibility
  decision with `spec:AST-115` FR2 and FR5–FR8.
- Owner visibility: filtering out a line does not remove its band.
- `referenceLine`, and the error bar's bounds, color and caps — uncontracted.
- A color link for error bars — uncontracted; an error bar keeps its own color.
- A stack top as an error bar's bound — not inferred; the bounds stay `high`
  and `low`.
- An `area()` owner — uncontracted (OQ1); a band that names an area has a
  broken link (FR-B3).
- A string identity for serialized configurations — uncontracted.

## Public API and concepts

| Concept                                                      | Closed values or states                                                             | Meaning                                                                                                     | Default               | Owner                       | Stability    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------- | ------------ |
| `series`                                                     | a definition that `line()` built                                                    | the band's line; the band paints with the line's base color                                                 | none (standalone)     | `module:Chart/utilityMarks` | experimental |
| `color`                                                      | a CSS color                                                                         | the color of a standalone band; the type rejects it beside `series`, and it never paints beside `series`    | `var(--color-accent)` | `module:Chart/utilityMarks` | experimental |
| line base color                                              | explicit color, palette color, fallback                                             | the line's non-blank explicit color, else its palette color for this render, else the fallback series color | —                     | `line()`                    | experimental |
| errorBar `series`                                            | a definition that `bar()` built                                                     | the error bar's bar; each whisker paints at the x of that bar's point for its row                           | none (its own x)      | `module:Chart/utilityMarks` | experimental |
| `resolveBandLinks()`, `resolveErrorBarLinks()`, `seriesLink` | per-render map from band to color; per-render resolved points; factory registration | find owners in the current `series`; package-internal, not exported                                         | —                     | `module:Chart/utilityMarks` | internal     |

## Behavioral contract

| ID    | Invariant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Basis                     | Draft review state |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------ |
| FR-B1 | A band with `series` MUST paint with its line's base color when that definition was built by `line()` and is in the same render's `series`. The chart finds the line by object identity, after it assigns palette colors and before any mark paints. The color follows the line's own precedence: a non-blank explicit color, else its palette color for this render, else the fallback series color. The band paints through its own render, and its place in `series`, before or after its line, does not change the result.                                                               | DEC-1                     | human decision     |
| FR-B2 | The link MUST change color only. A linked band takes no palette slot. It adds no legend item, tooltip row or table column. It keeps its geometry, its y-domain contribution, its opacity (default 0.15) and its paint position in `series`. Several bands can name one line.                                                                                                                                                                                                                                                                                                                 | DEC-1; `spec:AST-115` FR2 | human decision     |
| FR-B3 | When the named definition is not in the current render's `series`, or was not built by `line()`, the band MUST paint with the fallback series color at its opacity. It reads no color from that definition. In development the chart warns once per Chart mount, however many of its bands are unlinked. The chart renders in every case.                                                                                                                                                                                                                                                    | DEC-1                     | human decision     |
| FR-B4 | A band without `series` MUST paint with its `color`, else the fallback series color.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | current behavior          | settled            |
| FR-B5 | `BandOptions` MUST reject `series` and `color` together at type-check time. When a caller bypasses the type, the link wins: `color` does not paint, also when the link is broken.                                                                                                                                                                                                                                                                                                                                                                                                            | `spec:AST-002`; DEC-1     | human decision     |
| FR-E1 | An error bar with `series` MUST paint each whisker at the x of its bar's resolved point for the same row, when that definition was built by `bar()` and is in the same render's `series`. For grouped bars the x includes the bar's place in its group. A stacked bar definition resolves to its own segment's x, which is its stack's x, so an error bar that names any segment of a stack draws on that stack. The error bar's place in `series` does not change the result. When the bar resolves no points (a linear x axis), the whiskers keep their own x and the chart does not warn. | DEC-2                     | human decision     |
| FR-E2 | The error-bar link MUST change the painted x only. Each whisker keeps its `high` and `low` bounds with no stack offset, its color, stroke width and caps, and its paint position in `series`. The pointer stream's nearest point and the chart context's resolved points keep the error bar's own x. A linked error bar takes no palette slot and adds no legend item, tooltip row or table column.                                                                                                                                                                                          | DEC-2; `spec:AST-115` FR2 | human decision     |
| FR-E3 | When the named definition is not in the current render's `series`, or was not built by `bar()`, the error bar MUST draw as one without `series`, at its own x: the category center on a band x axis, the data x on a linear x axis. It reads no position from that definition. In development the chart warns once per Chart mount, however many of its error bars are unlinked. The chart renders in every case.                                                                                                                                                                            | DEC-2                     | human decision     |
| FR-E4 | An error bar without `series` MUST draw each whisker at the center of its category (a band x axis) or at its x value (a linear x axis).                                                                                                                                                                                                                                                                                                                                                                                                                                                      | current behavior          | settled            |
| FR-E5 | `ErrorBarOptions` MUST accept only a series definition as `series`; a data key fails the type check.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | DEC-2                     | human decision     |

A link is valid within one render. A band or error bar and its owner that a
caller builds again on each render link. A memoized band or error bar whose
owner is built again names a definition that is not in the current `series`,
so FR-B3 or FR-E3 applies. One definition in two charts is outside the
`SeriesDef` contract, which makes each definition single-use per chart; the
chart cannot detect it and promises no warning.

A blank-string line color counts as unset by the line's precedence. Such a
line takes no palette slot, so the line and its band paint the fallback series
color.

### Transformation and precedence order

- **ORD1 — Palette, then links, then paint.** The chart assigns palette colors
  to the current `series`, then resolves band links against that `series`, then
  lays out every series, then moves each linked error bar to its bar's x in the
  points it paints, then calls each mark's own render in array order. The
  pointer stream and the chart context read the laid-out points.

## Accessibility contract

The link adds no accessibility behavior. Built-in access to bound values is a
separate decision (see Ownership boundary).

## Design relationships

| Anatomy or state | Design requirement                   | Representation authority | Module contract |
| ---------------- | ------------------------------------ | ------------------------ | --------------- |
| band fill        | a band takes the color of its series | unsettled                | FR-B1           |

## Parent and system relationships

- `component:Chart` owns palette assignment, series order and the render pass;
  it calls this module after palette assignment.
- `line()` owns its base-color precedence and registers the definitions it
  builds; this module reuses both.

## Verification map

| Contract | Verification                                           | Representative states                                                                                                                                                                                                                  | Mutation or failure expectation                                                                                      |
| -------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| FR-B1    | `band.test.tsx`; real-browser capture                  | palette line; explicit line; blank-string line; light and dark; a theme change; a palette-slot change; band before its line; two lines on one data key; a wrapped band render                                                          | a band that ignores `series`, resolves before palette assignment, or is painted without its own render, fails        |
| FR-B2    | `band.test.tsx`                                        | nested bands on one line; other series' slots with and without linked bands; legend items, derived tooltip rows, table columns, y-domain, geometry and paint order                                                                     | a linked band that takes a slot, or moves in paint order, fails                                                      |
| FR-B3    | `band.test.tsx`                                        | memoized band with a rebuilt line; line removed from `series`; a custom definition that copies the `line` type; `bar` with an accessor; `dotGL`; `area`                                                                                | a band that reads the stale line's palette color, accepts a copied type, or does not warn, fails                     |
| FR-B4    | `band.test.tsx`; `marks.test.tsx`                      | band without `series`, with and without `color`                                                                                                                                                                                        | a changed standalone color fails                                                                                     |
| FR-B5    | `band.test.tsx` compiler type assertions; runtime test | `series` with `color`, typed and untyped                                                                                                                                                                                               | removing the exclusion fails the type check; a `color` that paints beside `series` fails                             |
| FR-E1    | `errorBar.test.tsx`; real-browser capture              | three grouped bars; two grouped stacks with error bars on different segments; an error bar before its bar                                                                                                                              | a whisker that is not at the center of its rendered bar path fails; the oracle reads the bar's own path              |
| FR-E2    | `errorBar.test.tsx`; real-browser capture              | bounds of a stacked bar's error bar against the same error bar without `series`; default color; a pointer event and the context with and without the link, the error bar listed before its bar; Annotations Error bars story unchanged | a whisker that moves vertically or changes color fails; a pointer event or context point that follows the link fails |
| FR-E3    | `errorBar.test.tsx`                                    | memoized error bar with a rebuilt bar; a bar from another chart; a line on band and linear x axes; a custom definition that copies the bar type; a bar on a linear x axis (resolves no points, no warning)                             | a whisker that reads the stale bar's x, accepts a copied type, loses its own x, or warns wrongly, fails              |
| FR-E4    | `errorBar.test.tsx`; `marks.test.tsx`                  | grouped bars without `series`; a single bar with and without `series`                                                                                                                                                                  | a moved unlinked whisker fails                                                                                       |
| FR-E5    | `errorBar.test.tsx` compiler type assertions           | a data key as `series`                                                                                                                                                                                                                 | accepting a string fails the type check                                                                              |

## Decision log

### DEC-1 — A band names its line; the line does not own the band

**Reference:** `module:Chart/utilityMarks/DEC-1`
**Decider:** `<pending engineering-owner approval>`

A band takes an optional `series` that names a `line()` definition in the same
chart, and the chart paints the band with that line's color. One mark draws an
interval, and the caller keeps the paint order. Only a mark with one base color
can own a band, so the owner is a definition that `line()` built.

Rejected: a `band` option on `line()`, because it duplicates `band()` and cannot keep the band's own paint position.
Rejected: `key`, `label` or `group` as the link, because none is a unique identity.
Rejected: eligibility by the `type` string, because a custom definition can copy it and paint another color.
Rejected: any primary series as owner, because accessor, multicolor, WebGL and custom marks paint colors that their definition does not describe.

### DEC-2 — An error bar names its bar and takes that bar's x

**Reference:** `module:Chart/utilityMarks/DEC-2`
**Decider:** `<pending engineering-owner approval>`

An error bar takes an optional `series` that names a `bar()` definition in the
same chart. Each whisker then draws at the x of that bar's point for its row,
which the bar already resolves with its group and stack. So a reader sees each
interval on the bar it belongs to. The bounds stay the caller's `high` and
`low`, and the error bar keeps its own color.

Rejected: `group` and `stack` options on `errorBar()`, because they repeat the bar's slot math and can drift from the bar.
Rejected: a data key as the link, because two bars can read one key.
Rejected: the stack top as the bound, because an interval is the caller's data, not the stack's total.

## Open questions

- **OQ1 — Area owners.** Can an `area()` definition own a band, and does the
  band take its fill color? (`human-api`)

## Content boundary

This record does not duplicate consumer signatures or examples, palette
assignment, the render pass, current audit results or implementation steps. It
links to their canonical owners.
