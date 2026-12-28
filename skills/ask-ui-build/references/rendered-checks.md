# Rendered checks during implementation

Choose checks that could change this implementation. Inspect the running artifact with available project tools. Use permitted disposable data and simulate failures in an authorized test environment to check isolation and recovery. Never disturb live services, submit real transactions, destroy data or use private records just to complete a test. Track any temporary preview you start and stop only resources you own on completion or failure.

## Start with the whole screen

Look at the actual image at a readable scale, including the initial viewport and what follows it. Compare with the prior display for a change. Is the intended first fact or action prominent? Are related data, headings, values and controls grouped? Check whether type, contrast, spacing, imagery, borders and repeated surfaces express priority or create noise. Confirm assets load, crops preserve the subject and controls remain legible over imagery.

Use supported viewport sizes. For a responsive web page without specified breakpoints, 360 and 1280 CSS pixels are useful starting probes. Also inspect the width where a critical group starts to wrap. Keep reading and keyboard order logical as columns reflow. An intentional local scroll area may serve a dense comparison. Unreachable actions, lost context or page-wide drift need correction. Check text enlargement, content under sticky bars, overlays, touch targets and spacing. Do not shrink text merely to hide clipping.

At narrow width, enlarge text to 200% where applicable. Inspect the top and bottom edges as well as horizontal overflow. A fixed-height header may clip text above the viewport even if the body fits. Prefer content-driven height and wrapping groups. Let a secondary illustration yield space before compressing the main task. Check that focus, warning text and controls remain reachable. Identify simulated checks separately from browser zoom, actual devices and assistive technology.

## Check the working area on business screens

With realistic rows, filters and long values, compare a short laptop window with a wide desktop. If supported, try 1366 × 768 and 1920 × 1080 CSS pixels and resize across the container's actual width limit. These are probes, not required breakpoints.

- Check the first usable row or field before scrolling and the area under sticky bars after scrolling. Trim duplicate header rows and excess padding. Keep touch targets, active filters and focused controls visible at increased text size.
- Compare usable width with the actual table or panel bounds. If empty gutters coexist with clipped values, wrapped actions or unnecessary scrolling, trace the limiting ancestor, grid track, nested padding or `max-width`. Give the work area flexible space while retaining local reading widths. Recheck with side panels open and closed. Keep intentional table scrolling when the data still need it.

## Check relationships within components

| Surface | Inspect and operate |
|---|---|
| Form and validation | Persistent label, required condition before entry, stable input while typing, correction next to the field, accessible association and a clear focus path. Test empty and whitespace handling only against the intended rules. |
| Select and trailing controls | Compare label-to-indicator gap, indicator width and indicator-to-edge inset separately with nearby controls. Check focus, keyboard choice and long options. Native arrow position cannot be deduced from text padding. Report visible crowding even if exact native bounds are unknown. |
| Lists and tables | Align headers, rows, units and contextual actions. Keep actions discoverable without hover. Exercise editing, cancel, save, loading and rejection where present. Reserve room so the neighboring data remain stable through changes. |
| Buttons, links and icons | Use native semantics where possible. Make the target and result discoverable. Check accessible name, keyboard activation, visible focus and pointer/touch feedback. Ensure the busy state prevents unsafe duplicates without losing the user's place. |
| Navigation and overlays | Follow the actual destination. Inspect selected and current states, scroll position, focus on entry, keyboard escape where supported, focus return and retained work. Keep warnings and the last part of long action labels visible. |
| Status and feedback | Make pending, success and failure visually and programmatically distinguishable. Keep blocking errors until resolved. Check for missing or repeated announcements, false progress and delayed layout shifts. Exercise reduced motion with the same result. |

Measure contrast on the actual backgrounds for relevant labels, supporting text, focus and state cues. Name the applicable target and method for any numerical claim. Automated scans can identify failures but cannot establish that a user understood the result.

## Check language, input and state together

Inspect the screen with optional details closed. Keep essential conditions, warnings and recovery visible. If instructions crowd out the task, trim repetition and move each step beside its control. Verify that optional explanations can be found and opened by keyboard and touch. For Japanese, avoid adding 「。」 to headings or button labels and 「、」 just for emphasis. Keep the punctuation that separates sentences in body copy.

Read localized strings with realistic names, units, dates and counts. Inspect text direction and enlargement where relevant. For Japanese, keep action and object intelligible when wrapping. Check mixed scripts and punctuation. Losing the end of a label can reverse the meaning if 「できません」 is clipped. Give the layout room before removing words that affect scope, cost or consequence.

On the web, try balanced wrapping for short headings and notices when supported. Inspect Japanese phrases at 200% as well as normal size. If a single character or the last part of a negative verb falls onto its own line, let decorative elements yield, adjust phrasing or provide a natural break between phrases. Allow even a long unbroken value to fit. A placeholder can clip inside a short field while the page shows no overflow. Use a shorter example or move it outside. Keep essential constraints visible. After submitting a long name, inspect the result with focus away from the field. A disabled one-line input may hide the only distinction between two items. Where that distinction matters, let the submitted value wrap in a read-only summary or provide an equivalent way to inspect it.

On a Japanese text field with a submit shortcut, compose kana, convert, choose a candidate and confirm it with Enter. Verify the text and focus remain intact and no submission occurs during composition. Then use the supported submission method once and inspect the resulting count. A synthetic composition test covers only the simulated events. State whether real IME input, assistive output or touch was actually exercised.

Use distinguishable values and verify the resulting draft, persisted state or relationship between result and source. Choose the relevant probes below.

- Save one item and edit again while the first save is pending. Check that the earlier completion does not mark the newer edit saved. Switch context and return where supported.
- Interrupt one independent region while another contains edits. Preserve authorized content and work. Verify scoped retry leaves healthy regions alone and distinguishes stale or partial data from an empty result.
- Reconcile an uncertain write through a supported status check before any unsafe retry. Distinguish a rejected operation from an acknowledged operation awaiting approval. Check cancellation before commitment and any promised restoration against the actual effect.
- For imports, test a rejected candidate and a valid apply using the real controls. Confirm rejected data does not enter a later save. For dependent results, change the source or selected scope and check whether the displayed answer is still current.

Keep evidence proportional. Record the actual target, state, action, expected and observed results, decisive evidence and any gap. Label a mocked result, code inspection, DOM check or screenshot by what it actually demonstrates.
