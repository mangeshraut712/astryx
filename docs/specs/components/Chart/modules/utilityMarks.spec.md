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
    "packages/charts/src/marks/seriesLink.ts"
  ]
}
```

## Contract at a glance

| Area                    | Contract                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public contract         | `band()` takes an optional `series`: the `line()` definition that the band belongs to. `BandOptions` makes `series` and `color` mutually exclusive.                                                                                                                                                                                                                       |
| Behavior                | Each render, after palette assignment, the chart finds a linked band's line by identity in that render's `series`. The band paints with the line's base color, by the line's own precedence. A line that is absent, or a definition that `line()` did not build, gives the fallback series color and one development warning per Chart mount. The link wins over `color`. |
| End-user impact         | People reading a line with an interval around it see the interval in the line's color, also when the line takes a palette color, the theme or mode changes, or the palette order changes. Palette slots, legend, tooltip, data table, geometry, y-domain, opacity and paint order do not change.                                                                          |
| Builder impact          | Optional. A caller passes the line definition to `band({series})` instead of copying its color. A band without `series` is unchanged.                                                                                                                                                                                                                                     |
| Compatibility/readiness | Source-compatibility break for canary callers that extend `BandOptions` as an interface or merge declarations into it: `BandOptions` is a type alias of a union. An intersection type still composes it. Runtime behavior without `series` is unchanged. The record contracts the band color link only.                                                                   |
| Review checks           | Reject a linked band that takes a palette slot, legend item, tooltip row or table column; a band that reads color from a definition outside the current render's `series`; an owner that `line()` did not build; a band that accepts `series` and `color` together; a linked band painted without its own render; a change to paint order through the link.               |
| Governing rules         | DEC-1 (pending owner approval); `spec:AST-115` FR2 (utility marks take no format); `spec:AST-002`. Context, not basis: `component:Chart` FR4 (draft).                                                                                                                                                                                                                     |

This table is a review projection; the body below is authoritative.

## Intent

A band often shows the uncertainty or range of one line. This module lets the
band name that line, so the chart gives the band the line's color and the two
cannot drift apart. The link carries color only.

This record contracts that color link. Other utility-mark behavior
(`errorBar`, `referenceLine`, and the band's geometry) stays with
`component:Chart` and is uncontracted here.

## Compatibility and migration

- Released default preserved: `yes`; a band without `series` paints as before
- Compatibility class: additive at runtime; a source-compatibility break for
  callers that extend or merge into `BandOptions` as an interface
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

**Does not own / non-goals**

- Palette assignment and series order — owned by `component:Chart`.
- The line's own paint precedence — owned by `line()`.
- Bound values in the tooltip and the data table — a separate accessibility
  decision with `spec:AST-115` FR2 and FR5–FR8.
- Owner visibility: filtering out a line does not remove its band.
- `errorBar` and `referenceLine` — uncontracted.
- An `area()` owner — uncontracted (OQ1); a band that names an area has a
  broken link (FR-B3).
- A string identity for serialized configurations — uncontracted.

## Public API and concepts

| Concept                            | Closed values or states                                 | Meaning                                                                                                     | Default               | Owner                       | Stability    |
| ---------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------- | ------------ |
| `series`                           | a definition that `line()` built                        | the band's line; the band paints with the line's base color                                                 | none (standalone)     | `module:Chart/utilityMarks` | experimental |
| `color`                            | a CSS color                                             | the color of a standalone band; the type rejects it beside `series`, and it never paints beside `series`    | `var(--color-accent)` | `module:Chart/utilityMarks` | experimental |
| line base color                    | explicit color, palette color, fallback                 | the line's non-blank explicit color, else its palette color for this render, else the fallback series color | —                     | `line()`                    | experimental |
| `resolveBandLinks()`, `seriesLink` | per-render map from band to color; factory registration | find lines in the current `series`; package-internal, not exported                                          | —                     | `module:Chart/utilityMarks` | internal     |

## Behavioral contract

| ID    | Invariant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Basis                     | Draft review state |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- | ------------------ |
| FR-B1 | A band with `series` MUST paint with its line's base color when that definition was built by `line()` and is in the same render's `series`. The chart finds the line by object identity, after it assigns palette colors and before any mark paints. The color follows the line's own precedence: a non-blank explicit color, else its palette color for this render, else the fallback series color. The band paints through its own render, and its place in `series`, before or after its line, does not change the result. | DEC-1                     | human decision     |
| FR-B2 | The link MUST change color only. A linked band takes no palette slot. It adds no legend item, tooltip row or table column. It keeps its geometry, its y-domain contribution, its opacity (default 0.15) and its paint position in `series`. Several bands can name one line.                                                                                                                                                                                                                                                   | DEC-1; `spec:AST-115` FR2 | human decision     |
| FR-B3 | When the named definition is not in the current render's `series`, or was not built by `line()`, the band MUST paint with the fallback series color at its opacity. It reads no color from that definition. In development the chart warns once per Chart mount, however many of its bands are unlinked. The chart renders in every case.                                                                                                                                                                                      | DEC-1                     | human decision     |
| FR-B4 | A band without `series` MUST paint with its `color`, else the fallback series color.                                                                                                                                                                                                                                                                                                                                                                                                                                           | current behavior          | settled            |
| FR-B5 | `BandOptions` MUST reject `series` and `color` together at type-check time. When a caller bypasses the type, the link wins: `color` does not paint, also when the link is broken.                                                                                                                                                                                                                                                                                                                                              | `spec:AST-002`; DEC-1     | human decision     |

The link is valid within one render. A band and a line that a caller builds
again on each render link. A memoized band whose line is built again names a
definition that is not in the current `series`, so FR-B3 applies. One
definition in two charts is outside the `SeriesDef` contract, which makes each
definition single-use per chart; the chart cannot detect it and promises no
warning.

A blank-string line color counts as unset by the line's precedence. Such a
line takes no palette slot, so the line and its band paint the fallback series
color.

### Transformation and precedence order

- **ORD1 — Palette, then link, then paint.** The chart assigns palette colors
  to the current `series`, then resolves band links against that `series`,
  then calls each mark's own render in array order.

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

| Contract | Verification                                           | Representative states                                                                                                                                                         | Mutation or failure expectation                                                                               |
| -------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| FR-B1    | `band.test.tsx`; real-browser capture                  | palette line; explicit line; blank-string line; light and dark; a theme change; a palette-slot change; band before its line; two lines on one data key; a wrapped band render | a band that ignores `series`, resolves before palette assignment, or is painted without its own render, fails |
| FR-B2    | `band.test.tsx`                                        | nested bands on one line; other series' slots with and without linked bands; legend items, derived tooltip rows, table columns, y-domain, geometry and paint order            | a linked band that takes a slot, or moves in paint order, fails                                               |
| FR-B3    | `band.test.tsx`                                        | memoized band with a rebuilt line; line removed from `series`; a custom definition that copies the `line` type; `bar` with an accessor; `dotGL`; `area`                       | a band that reads the stale line's palette color, accepts a copied type, or does not warn, fails              |
| FR-B4    | `band.test.tsx`; `marks.test.tsx`                      | band without `series`, with and without `color`                                                                                                                               | a changed standalone color fails                                                                              |
| FR-B5    | `band.test.tsx` compiler type assertions; runtime test | `series` with `color`, typed and untyped                                                                                                                                      | removing the exclusion fails the type check; a `color` that paints beside `series` fails                      |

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

## Open questions

- **OQ1 — Area owners.** Can an `area()` definition own a band, and does the
  band take its fill color? (`human-api`)

## Content boundary

This record does not duplicate consumer signatures or examples, palette
assignment, the render pass, current audit results or implementation steps. It
links to their canonical owners.
