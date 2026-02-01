# Upload & Process: Loading State (updated for parallel batches)

## Design decision: allow parallel batches

**User can start another batch while one is still processing.** After clicking "Process now", the current selection is submitted and the upload area is cleared so they can immediately select new files and click "Process now" again. Multiple batches process at the same time.

---

## Implementation changes from “block during processing”

1. **State:** Use a **processing count** (`processingBatchCount`) instead of a boolean. Increment when starting a request, decrement in `.finally()` when that request completes (success or error).

2. **Do not disable "Process now"** while a batch is processing. "Process now" stays enabled only when there are `pendingFiles` (unchanged). After submit, `pendingFiles` is cleared so the button becomes disabled until they add new files—so the natural flow is: submit → area clears → user adds more files → "Process now" enabled again.

3. **Visual feedback:** Show a single line that reflects how many batches are in flight, e.g.:
   - "Processing 1 batch…" (spinner)
   - "Processing 2 batches…" (spinner)
   Hide the line when `processingBatchCount === 0`.

4. **Per-request handling:** On "Process now" click:
   - Build FormData from current `pendingFiles`, then set `pendingFiles = null` and call `updateUploadUI()` so the preview clears and the user sees an empty slot to add the next batch.
   - Increment `processingBatchCount`; update the processing indicator (show/hide, update text).
   - Call `apiProcessBatch(formData)`.
   - In `.then()`: prepend records, call `refreshAll()`.
   - In `.catch()`: keep existing `alert(err.message || 'Processing failed')`.
   - In `.finally()`: decrement `processingBatchCount`; update or hide the processing indicator.

5. **No need to disable** the file input or drag area during processing—users are encouraged to add the next batch while others run.

---

## Summary

| Before (block) | After (parallel) |
|----------------|------------------|
| `processingBatch` boolean | `processingBatchCount` number |
| Disable "Process now" and Schedule while processing | Do not disable; button state still depends only on `pendingFiles` |
| Disable upload area during processing | Leave upload area enabled |
| "Processing N image(s)…" | "Processing N batch(es)…" (N = in-flight count) |
| Clear state in `.finally()` | Decrement count in `.finally()` |

Same files to touch: [frontend/app.js](frontend/app.js), [frontend/index.html](frontend/index.html), [frontend/styles.css](frontend/styles.css). Spinner and placement of the indicator remain as in the original plan; only the state variable, the copy ("N batch(es)"), and the lack of disabling are updated.
