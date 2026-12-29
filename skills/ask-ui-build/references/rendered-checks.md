# Rendered checks during implementation

Choose checks that could change this implementation. Inspect the actual image of the first working path. Verify any simulated enlargement on the text people need to read. After a repair, reopen the same state on the new revision and repeat the check before relying on it. Use permitted disposable data and simulate failures in an authorized test environment to check isolation and recovery. Never disturb live services, submit real transactions, destroy data or use private records just to complete a test.

## When a preview server is needed

Before launch check existing listeners. Prefer the project's lifecycle helper. Keep the handle, process and group IDs where available, working directory, start time and port. Register cleanup for success, failure, timeout and interruption. Track detached browser test servers separately. In a finally or exit path, confirm identity again before gracefully stopping only the owned processes. Verify both process exit and listener closure. A port, command or reused PID alone proves no ownership. Preserve pre-existing and ambiguous services. Report uncertain cleanup separately from test results. Leave a new server running only on explicit request, with its handle and stop instructions.

## Start with the whole screen

Look at the actual image at a readable scale, including the initial viewport and what follows it. Compare with the prior display for a change. Is the intended first fact or action prominent? Are related data, headings, values and controls grouped? Check whether type, contrast, spacing, imagery, borders and repeated surfaces express priority or create noise. Confirm assets load, crops preserve the subject and controls remain legible over imagery. On edge-to-edge sections check the actual edges and inherited gutters. Check first paint and settled positions with motion reduced. Match each informative image to its text alternative or surrounding explanation, including after a chapter change. Follow the same sequence without images. Keep purely decorative art out of the reading order.

Use supported viewport sizes. For a responsive web page without specified breakpoints, 360 and 1280 CSS pixels are useful starting probes. Also inspect the width where a critical group starts to wrap. Keep reading and keyboard order logical as columns reflow. An intentional local scroll area may serve a dense comparison. Unreachable actions, lost context or page-wide drift need correction. Check text enlargement, content under sticky bars, overlays, touch targets and spacing. Do not shrink text merely to hide clipping.

### Can the same decision still be made?

Use normal text as a baseline. On responsive surfaces try the narrow supported layout with enlarged text as well. For example, 320 CSS pixels with text at 200% can expose a problem missed by testing each change alone. Follow the product's supported range. Label any stress test outside it. Distinguish simulated font scaling, browser zoom and actual devices.

1. **Read the settled choice.** Change just one value, such as the 14th to the 15th of the same month. Close the picker, move focus away and read back the selected day from the screen each time. Compare with the control value and the result. Both dates may fit in the open list yet look identical when closed. Repeat with an active filter and its clear action if relevant.
2. **Check inside the page.** Even with no horizontal overflow, a fixed header can clip above the viewport, a title can cover the logo and neighboring figures can collide. Inspect the actual glyphs, including the last digit and unit. Scroll the focused control past fixed bars. Check its warning and next action. A short horizontal action wrapping one character per line may push the result out of view.
3. **Give the group room.** Move a complete field or action to the next row before squeezing its contents. Let header height follow content. Move a caption out of a crowded image or return controls to normal flow when they intersect. Keep intentional layouts that remain readable. Retest the same values and adjacent widths, then verify the ordinary layout still works.

### Check a web text simulation

Use the project's browser tools. If a comparable check is missing, [text-check.mjs](text-check.mjs) exports a self-contained browser function. It needs no application changes, server or extra package. For example, in a harness that supports function handles, import `startTextCheck` from the installed file and use a **fresh disposable page** already showing the desired state. Use a small set of unique selectors for the actual text holders, including nested labels. Choose the viewport before measuring.

```js
// From a local test harness. Adapt the import path, selectors and readiness check.
import { startTextCheck } from "./text-check.mjs";
try {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const probe = await page.evaluateHandle(startTextCheck, {
    targets: ["main h1", "form label[for=team]", "#team"], scale: 2
  });
  // Wait for the current view, fonts and any reflow transitions to settle.
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const dimensions = await probe.evaluate(read => read());
  console.log(dimensions);
  await page.screenshot({ path: imagePath });
} finally {
  await page.close();
}
```

Open the captured image. Read the distinguishing text and try the action in a permitted test environment. Compare with the ordinary view. Use the same content when checking a repair.

- With no scale argument the check only measures. A factor above 1 overrides inline font sizes throughout the body from a single snapshot. Use this only on disposable test documents. Never apply it twice or inject it into a live session. It simulates computed CSS sizes in the light DOM, leaving root units unchanged. Inspect embedded documents, shadow content, pseudo-elements, canvas and native widgets separately as needed.
- The result follows target order. `measured` means that the same element has a layout box and its computed font size matches the request. It says nothing about readability. A missing, ambiguous, replaced, hidden or mismatched target leaves that observation unverified. Check again after rendering changes. If measuring a different state, start fresh at normal size.
- Inspect page and local overflow, off-screen rectangles, and any intersection between important labels or actions. A null overflow means the axis has no measurable client size. Check clipping inside ancestors and occlusion in the image even with zero overflow. Expected scrolling or readable text over imagery can be correct. Never infer a defect or a visual pass from geometry alone.

## Check the working area on business screens

With realistic rows, filters and long values, compare a short laptop window with a wide desktop. If supported, try 1366 × 768 and 1920 × 1080 CSS pixels and resize across the container's actual width limit. These are probes, not required breakpoints.

- Check the first usable row or field before scrolling and the area under sticky bars after scrolling. Trim duplicate header rows and excess padding. Keep touch targets, active filters and focused controls visible at increased text size.
- Compare usable width with the actual table or panel bounds. If empty gutters coexist with clipped values, wrapped actions or unnecessary scrolling, trace the limiting ancestor, grid track, nested padding or `max-width`. Give the work area flexible space while retaining local reading widths. Recheck with side panels open and closed. Keep intentional table scrolling when the data still need it.

## Compare and refine the composition

For a new page or substantial redesign, compare the representative view against the chosen composition or supplied target at matching content, state, viewport and text size. For an existing screen, inspect the same task before and after. Check what is gained and what moves out of view. When a supplied target has different copy or data, compare the intended hierarchy and adjacencies. Record justified changes for access or reflow.

- Inspect the first viewport at overview size, then at reading size. Adjust the content order, proportions and emphasis if navigation, repeated containers or secondary copy dominate the subject. Then refine baselines, type, icon weight, wrapping and crops. Use the adopted semantic spacing roles. Put a shared fix at the owner of the component or tokens and retain content-specific composition in the screen.
- Exercise the transition that could break the composition. Resize across a real change of control while it has focus, sort a list so the selected row moves, or open a message at the viewport edge. Check what remains visible, reachable and selected. At large text sizes, inspect the focused item in the viewport. When its detail is out of view, check how someone discovers it, reaches it and returns. Verify that coupled views agree on identity, time, value and missing data, including intermediate states where relevant.
- Before measuring the settled result, wait for the expected route, active subject, settings and result revision. Where relevant confirm the new suggestions, loaded font, image and redrawn plot. Use a bounded wait for observable conditions. A timeout or stale view leaves this measurement unresolved. A fixed delay cannot establish readiness. Inspect pending and intermediate states separately.
- Inspect short identifiers, dates, units and selected labels in the final font. Prefer a break between an identifier and the following label. Keep long values available. Check whole English words after switching language and underline clearance below glyphs at reading size and enlarged.
- Reinspect the changed relationship and a neighboring use. Document an actual loss as well as a gain when there is a tradeoff. Geometry can show where a control moved. Improved comprehension needs separate evidence.

## Follow the same object through change

Choose a probe that would expose a plausible error.

- **Available space.** Fit columns using their minimum readable widths plus gaps within the actual parent. Measure a gap in place to catch a parent gap added to a child margin. Try one step on either side of a wrap. If a fixed bar hides the action at large text sizes, try normal flow. For static content, follow the transition into the next section and check print order when required.
- **Linked decisions.** Where one record explains another, keep the source, affected item and consequence identifiable after filtering. Try two active conditions, no matches, then clear one or all as supported. Verify which conditions changed, which item is still selected and whether its edits survived. If the source is filtered out, preserve enough context to explain the consequence without presenting it as a match. Distinguish an unknown input from a zero or an all-clear.
- **Identity.** Choose a row that moves several places on sort. Compare the selected name, mark, details and action after the move. Distinguish selection from focus in forced colors. If the panels separate, put a route to the updated detail near the selection. Check that the heading and text become readable and return restores the same row, position and work. Use a name or marker alongside color.
- **Focus.** Change width with focus on a control that will be replaced. Only transfer focus if that control owned it. Repeat while typing elsewhere, including when an asynchronous result arrives. Check the whole focus ring against clipping and sticky layers. Tab through once to detect accidental extra scroll stops.
- **Hit area.** Try the target edges and the adjacent action. Check what actually receives the press, release and activation when digits grow, a selection mark appears, a button becomes busy or a notice opens. Reserve room for changing content. Move feedback inline if it covers the next action.
- **Overlays.** Reopen during dismissal. A late close must leave the new instance intact. Move a suggestion field up to the edge, fully outside the visible area and back. At zero visible area, including mere edge contact, a detached invisible suggestion must not replace typed text on Enter. Return just inside, verify visibility and restored access, then choose the intended item.
- **Edits.** Keep the edit action near its value through reflow. When the change matters, place the saved and proposed values together. Move focus away before explicit confirmation and check that no unintended commit occurs. While a control is unavailable, show the reason and supported way forward where the decision happens.

## Check relationships within components

| Surface | Inspect and operate |
|---|---|
| Form and validation | Persistent label, required condition before entry, stable input while typing, correction next to the field, accessible association and a clear focus path. Test empty and whitespace handling only against the intended rules. |
| Select and trailing controls | Compare label-to-indicator gap, indicator width and indicator-to-edge inset separately. Allow room for the longest realistic choice, even when the initial value is short. Check keyboard selection and distinguishable endings at narrow widths. Reserve space for the indicator and both gaps independently. Compare optical centering with neighboring controls in enabled, focused and disabled states. Repeat for a unit, clear control or calendar icon. Native arrow position cannot be deduced from text padding. Keep native semantics or equivalent keyboard behavior. Report visible crowding even if exact native bounds are unknown. |
| Lists and tables | Align headers, rows, units and contextual actions. Keep actions discoverable without hover. Exercise editing, cancel, save, loading and rejection where present. Where a page-level save is primary, keep row actions quieter but easy to find. Compare header and value baselines, action bounds and the adjacent column before and after hover, focus, a long label and loading. Reserve space across states. Verify the narrow scroll or reflow strategy on touch and keyboard. |
| Buttons, links and icons | Use native semantics where possible. Make the target and result discoverable. Check accessible name, keyboard activation, visible focus and pointer/touch feedback. Ensure the busy state prevents unsafe duplicates without losing the user's place. |
| Navigation and overlays | Follow the actual destination. Inspect selected and current states, scroll position, focus on entry, keyboard escape where supported, focus return and retained work. Keep warnings and the last part of long action labels visible. |
| Status and feedback | Make pending, success and failure visually and programmatically distinguishable. Keep blocking errors until resolved. Check for missing or repeated announcements, false progress and delayed layout shifts. Exercise reduced motion with the same result. |

Measure contrast on the actual backgrounds for relevant labels, supporting text, focus and state cues. Name the applicable target and method for any numerical claim. Separate detected violations, incomplete results and checks never run. Inspect each unresolved element in context or report the remaining gap. Investigate warnings against the visible state and actual committed value even when a click completed. Diagnose bad test conditions, product defects and visible harm separately. A clean scan cannot establish understanding.

## Check language, input and state together

Inspect the screen with optional details closed. Keep essential conditions, warnings and recovery visible. If instructions crowd out the task, trim repetition and move each step beside its control. Verify that optional explanations can be found and opened by keyboard and touch. For Japanese, avoid adding 「。」 to headings or button labels and 「、」 just for emphasis. Keep the punctuation that separates sentences in body copy.

Read localized strings with realistic names, units, dates and counts. Inspect text direction and enlargement where relevant. For Japanese, keep action and object intelligible when wrapping. Check mixed scripts and punctuation. Losing the end of a label can reverse the meaning if 「できません」 is clipped. Give the layout room before removing words that affect scope, cost or consequence.

On the web, try balanced wrapping for short headings and notices when supported. Inspect Japanese phrases at 200% as well as normal size. If a single character or the last part of a negative verb falls onto its own line, let decorative elements yield, adjust phrasing or provide a natural break between phrases. Allow even a long unbroken value to fit. A placeholder can clip inside a short field while the page shows no overflow. Use a shorter example or move it outside. Keep essential constraints visible. After submitting a long name, inspect the result with focus away from the field. A disabled one-line input may hide the only distinction between two items. Where that distinction matters, let the submitted value wrap in a read-only summary or provide an equivalent way to inspect it.

On a Japanese text field with a submit shortcut, compose kana, convert, choose a candidate and confirm it with Enter. Verify the text and focus remain intact and no submission occurs during composition. Then use the supported submission method once and inspect the resulting count. A synthetic composition test covers only the simulated events. State whether real IME input, assistive output or touch was actually exercised.

Use distinguishable values and verify the resulting draft, persisted state or relationship between result and source. Choose the relevant probes below.

- Save one item and edit again while the first save is pending. Check that the earlier completion does not mark the newer edit saved. Where supported, switch items, revert one and check the other draft. If another window can update the same record, distinguish an earlier successful save from the newer known value.
- Interrupt one independent region while another contains edits. Preserve authorized content and work. Verify scoped retry leaves healthy regions alone and distinguishes stale or partial data from an empty result.
- Reconcile an uncertain write through a supported status check before any unsafe retry. Distinguish a rejected operation from an acknowledged operation awaiting approval. Check cancellation before commitment and any promised restoration against the actual effect.
- For imports, test a rejected candidate and a valid apply using the real controls. Confirm rejected data does not enter a later save. For dependent results, change the source or selected scope and check whether the displayed answer is still current.

Keep evidence proportional. Record the actual target, state, action, expected and observed results, decisive evidence and any gap. Label a mocked result, code inspection, DOM check or screenshot by what it actually demonstrates.
