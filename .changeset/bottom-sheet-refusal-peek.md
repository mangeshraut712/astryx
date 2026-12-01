---
'@astryxdesign/core': patch
---

[feat] BottomSheet: a dismissal the sheet's owner refuses, and answers in the same update by opening an Astryx Dialog, AlertDialog or Core sheet confirmation (not another sheet, a native dialog or another library's modal), now waits at the sheet's peek while that dialog is open, instead of springing back to the detent it left. A sheet with a peek detent waits there; any other sheet keeps a quarter of its fully open height in view, with its grabber above the screen's edge. When the dialog closes and the sheet stays open, it returns to its detent; when the sheet closes, it leaves from the peek. A refusal that opens no dialog still springs back, and `isOpen` and `onOpenChange` keep their meaning. The Tokenizer and PowerSearch sheets' discard confirmations show it with no change of their own. No prop, type or export changes.

@imdreamrunner
