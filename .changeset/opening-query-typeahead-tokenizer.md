---
'@astryxdesign/core': patch
---

[chore] Internal: `BaseTypeahead`, `Typeahead`, and `Tokenizer` can mount holding an opening query that another Core component passes them through a package-internal context, so PowerSearch can open a value editor on text the person typed (`component:BaseTypeahead` FR18, `component:Typeahead` FR14, `component:Tokenizer` FR31). The input holds the text as if typed and searches it only after the threshold and the debounce, once it has focus; a Tokenizer's sheet starts its first open after mount searching it, or opens as the Tokenizer mounts (a Tokenizer disabled at mount opens no sheet and tells its owner at once). No prop, handle method, export, or rendered output changes for callers.

@imdreamrunner
