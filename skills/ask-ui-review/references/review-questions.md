# Questions for a UI review

Choose relevant questions according to the task, surface and available evidence. They are prompts for observation. Do not send a fourteen-row report for a small change, assign a single quality score or count one problem repeatedly.

| Axis | What the reviewer should try or inspect |
|---|---|
| 1 目的 · Purpose | From the initial screen, explain what can be accomplished and who needs the result. Check the answer against the actual request. |
| 2 注意 · Attention | Note the first meaningful element. Compare the emphasis of the main choice, supporting facts, optional details and warnings. Check what stays visible at a narrow width. |
| 3 発見 · Discovery | Find the action without a walkthrough. Check links, editable areas, selection, secondary actions and touch access without hover. |
| 4 予測 · Prediction | Before acting, identify the target, scope, outcome and timing. Can a reader tell whether the button submits for approval or commits the change immediately? |
| 5 状態 · State | Distinguish idle, focus, pressed, selected, disabled, pending, complete, failed and unknown where applicable. Confirm that status describes the current item and values. |
| 6 因果 · Cause and effect | Act once and follow the changed region, acknowledgment and result. Look for delayed responses, unexpected movement, stale feedback or possible duplicate actions. Verify a reduced-motion path. |
| 7 障害 · Failure | Exercise a safe rejection or independent failure. Check retained work, healthy content, dependent actions, partial results and visible recovery. Treat a missing confirmation as unresolved until reconciled. |
| 8 可逆性 · Reversibility | Check disclosure of material loss, costs, consent or sharing before commitment. Test what cancel prevents and what undo actually restores. Verify recovery limits. |
| 9 継続 · Continuity | Navigate away and back, interrupt and resume, or continue after completion. Check selection, scroll, focus, drafts, pending results and the next meaningful step. |
| 10 包摂性 · Inclusion | Try applicable keyboard, pointer, touch and assistive paths. Inspect accessible names, reading order, target spacing, contrast, text enlargement and alternatives to drag, color and motion. |
| 11 情報の必要性 · Necessity | Consider removing a subtitle, disclaimer or technical explanation. Would it change a correct decision or safe recovery? If prose obscures the task, could it be shortened, split by step or shown on demand? Check that crucial conditions remain visible with details closed. |
| 12 表現の自然さ · Natural language | Read labels, nearby values and feedback as the intended reader. Can the reader tell who does what, what changed, and what remains uncertain? Compare the wording with product terms and actual effects. In Japanese, question trailing 「。」 on headings and labels and dramatic pauses from 「、」. Preserve meaningful breaks in prose, quotations and intentional names. |
| 13 視覚的完成度 · Visual finish | Inspect the overall rhythm, then type, wrapping, imagery, baselines, icon alignment and internal spacing. Compare adjacent controls at actual size across states and widths. |
| 14 操作効率 · Efficiency | Count steps, repeated entry, detours or unnecessary interruptions. Compare with a feasible shorter path that preserves consent, accuracy and recovery. |

## Match the evidence to the question

For an existing project, enter the view as a user would. Check whether the same choice is clear inside the surrounding shell and whether returning preserves context. If the request includes repairs, give the builder a reproducible observation and the condition that would resolve it. Reopen that state on the changed revision, then inspect the normal path. For review alone, stop at the finding.

Verify that the requested display conditions actually reached the relevant text. Use project evidence or, when `ask-ui-build` is selected, its optional text check on a disposable test view. A measured box, stored image or successful test does not establish what was readable. If image access is unavailable, state which visual questions remain open and continue the checks you can support.

- Inspect the initial viewport and the transition to the next section. A dense table can support comparison. A prominent title can explain an unfamiliar product. Identify concrete consequences such as the only decision input falling below a repeated introduction, or an action moving away from its row during editing.
- In a business application, compare the same populated view at short and wide sizes, including above any layout cap. Record the viewport, space taken by stacked headers, first usable rows and side gutters where measurable. Does extra width reveal data or only enlarge the margins while values wrap or scroll? Are header actions far from their targets? Tie a finding to a lost comparison, hidden work or unnecessary travel. Intentional reading margins alone are no defect. Verify the cause before attributing it to CSS.
- For a select, inspect both the text-to-arrow gap and arrow-to-frame inset. One cannot establish the other. CSS values or a non-overflow test cannot prove optical balance. Keep exact native geometry unknown if it cannot be measured. A visible imbalance can still warrant repair. Include the width of the indicator itself. Compare the same three distances for units, date icons and clear controls with adjacent fields. Preserve working keyboard behavior.
- On repeated rows compare column edges, baselines, adjacent data and relative emphasis of page and row actions. Try idle, hover, keyboard focus, a long label and loading. Check discovery on touch and access after narrow reflow or local scrolling. If one instance shifts, sample another use of the same component.
- For responsive web layouts, use actual supported widths. If no width is specified, 360 and 1280 CSS pixels can expose different failures. Check the relevant wrap threshold, enlarged text, feedback and keyboard focus. Combine narrow width and text enlargement where supported. Read back two similar selections after closing the control. Look for clipped distinguishing characters and internal overlaps even when nothing extends past the page edge. Inspect the entire hit area and painted focus, including an indicator drawn on a child. Identify whether a check used browser zoom, text scaling or a simulated viewport.
- For localized inputs, confirm that composition and conversion preserve text without premature submission. Check for truncated negation, units separated from numbers, ambiguous row names and mixed-script wrapping. Report whether a real IME and actual screen reader were used. If empty input, spaces or normalization lack a rule, flag the design gap separately from a violation. Check the agreed feedback and retained text after rejection. Distinguish missing records from records filtered out of the current view. DOM or synthetic events only support their measured scope.
- For uncertain or partial writes, compare accepted, failed and unresolved items to the underlying result. A warning that still invites an unsafe retry needs correction. Keep any unsupported guarantee about recovery or lack of loss open. Never provoke an unsafe live effect.

## Compare the intended and observed composition

Inspect the rendered view before reading the rationale. Record what attracts attention, what can be judged together and what seems to follow. Compare this with the task. For example, an optional tip in a repeated panel may look as important as a deadline. Explain what a change should help the reader see.

When comparing variants, use the same task, data, viewport and state wherever possible. Inspect the subject at a glance, then text and control alignment at actual size. Check where the composition changes, including when an image crops, a row moves, feedback appears or text grows. Look for a well-styled but misleading chart, a visible control covered by another layer, or a narrow version that loses a necessary comparison. Distinguish a harmful mismatch from a defensible aesthetic choice. Report any tradeoff and limit the claim to the observed evidence. Keep the existing review axes and finding format.

## Decide what needs to change

Use the first reading to locate the earliest mismatch. Give the builder an observable condition for the same state and size. Stay within review scope.

| Observed mismatch | Check before suggesting a repair |
|---|---|
| The subject or next step is unclear | Look at order, competing area and which facts appear together before asking for explanatory copy. On a static page, follow the reading sequence past the fold. Check that the text alternative or adjacent prose conveys the particular image’s meaning in order, without decorative noise. A screenshot alone leaves the accessible alternative unverified. |
| The visual treatment could belong to any product | Identify a concrete lost distinction. Does every section get the same emphasis, or does the crop hide what the text describes? Compare hierarchy, type and image relationships with the approved direction. Separate taste from impact. |
| The correct action works once its location is known | Compare the available cues with optional panels closed. For similar names, try each path from the same state. Check the resulting region, scope, selected item and return path. Repeated links to the same destination can be useful. An accessible name alone does not establish a visible distinction. |
| A value or selection is misread | Trace the label, unit, baseline and mark to the source. Choose a non-maximum, change its rank and compare the selected item with its detail. For continuous time check unequal intervals and compare the plotted extent with the actual range. |
| A scene is hard to find or motion suggests a different result | If the task is to find an event, try choosing it by meaning before using the known time. Check whether that cue survives reflow. Pause at a known time. Seek from both directions and compare position, value, label and accessible output. Check intermediate contrast, the next press and the reduced-motion path. |
| The task appears to finish but work is lost | Follow focus, the same target, unsaved input and accepted result through a switch, late response or recovery. Confirm the next action is visible and usable. |
| A check failed or reported a warning | Verify the intended screen and result had rendered. Reproduce with the actual input path. Separate test timing, implementation and user-visible impact. Preserve inconclusive results and unresolved access checks. |

Use quantitative diagnostics when requested or to settle a specific question. Identify the input, revision, method and what the measurement covers. A source scan may flag a fixed width inside a deliberately scrolling grid or miss a title over a photograph. Confirm the actual state, retain false positives and unmeasured checks, and keep any required project checks separate. Never remove useful space, content, imagery or focus cues merely to raise a score.

For a revised artifact, check the original failure and any adjacent state the repair could disturb. Do not require a second design for a local change or infer an interaction from a still image.

## Test understanding when feasible

For an authorized usability test, use a task in the participant's terms. Before acting ask what they expect. After acting ask what happened and what they would do next. Avoid hints, leading alternatives and implementation details. Observe first-attempt success, comprehension, hesitation, errors, re-reading, recovery and elapsed time where useful. Distinguish unfamiliar users from experienced users when that matters.

For comparisons, keep the tasks and data equivalent, conceal variant names and vary presentation order. Report counts with denominators, context, disagreements and unavailable observations. Separate participant behavior, expert inspection, automated checks and model simulation. Label predicted confusion as a hypothesis until observed with users. Never average away a harmful misunderstanding.
