# UI/UX design principles

Apply the decisions that affect this task. Keep the product's vocabulary, constraints and evidence in view. The worked examples depend on their stated conditions. A size, color, density, control style or number of screens is never a goal by itself.

## Eight foundations

| Principle | Decision to make |
|---|---|
| U01 人間中心設計 · Human goals | Establish who is doing what, in which situation and what counts as done. Order each screen around a recognizable purpose. Retain the next meaningful step when one exists. Do not infer a user's abilities or a product priority from a stereotype. |
| U02 情報設計・認知負荷 · Information and cognitive load | Separate the current choice, evidence for it, optional detail and exceptions. Try safe defaults, merging, reordering or removing duplication before adding instruction. Keep comparison inputs visible together. A first-time user may need clearer structure more than extra text. |
| U03 言語・マイクロコピー · Language | Make the purpose, target and effect predictable. Read the title, adjacent value, action, message and subsequent state together. Preserve meaningful distinctions when shortening. Do not invent validation, guarantees or product semantics to complete a sentence. |
| U04 アフォーダンス・シグニファイア · Observable ways to act | Use recognizable semantics, shape and placement for entering, choosing, moving and opening. Make affordances visible before interaction. Provide a name and a stable cue beyond color, position, hover, an icon or motion alone for critical meaning. |
| U05 操作の一貫性 · Consistent interaction | Keep equivalent controls, navigation and terms predictable across surfaces. Distinguish hover, focus, pressed, selected, disabled, processing, success, error and completed states where present. Connect changes to the trigger and preserve location. |
| U06 ユニバーサルデザイン・アクセシビリティ · Inclusive access | Consider differences in vision, experience, language, dexterity, input, device and temporary conditions. Make controls easy to reach and separate adjacent targets. Support keyboard, touch, pointer and assistive paths as applicable. Provide an equivalent precise action for drag, gesture or direct manipulation where needed. |
| U07 可逆性・安全性 · Reversibility and safety | Support real recovery when possible. Cancel prevents a commitment, undo reverses it, compensation creates another effect. Disclose target, scope, consequence and limits before risky commitments. Keep low-risk reversible changes easy. |
| U08 エラー耐性・部分障害 · Failure boundaries | Preserve valid authorized regions, selection, input and navigation. Keep regional errors perceptible through recovery. Retry only the safe affected scope. Distinguish empty, missing, stale, partial and complete. Never present missing data as zero. Withhold invalid aggregates and dependent actions. Block the whole screen only for a foundational authorization, security, integrity or dependency problem. |

## Choose how information reaches the user

For each candidate message ask what changes if it disappears. Test the choice in the state where a person makes the decision, including when they cannot see or hover over the screen.

When prose competes with a task, remove repetition and design commentary first. Shorten the rest, split instructions by step and place each beside its control. Put optional background behind a descriptive link or disclosure. Keep prerequisites, consequences, recovery and facts needed for comparison visible together when they matter. On reading surfaces, preserve the substance and organize it with headings and paragraphs.

Let typography mark Japanese headings and labels. Normally omit the final 「。」 even when a title ends in a verb. Use 「、」 to clarify meaning, never just to create suspense. Retain sentence boundaries in explanations and respect quoted text and product conventions.

| Need | Preferred means | Preserve or add detail when |
|---|---|---|
| Understand relationships | Proximity, order, alignment, labels and headings. Put a first action in the empty area it affects. | A domain distinction, input rule or prerequisite cannot be inferred. State it at the decision point. |
| Recognize status | Selected control, named status or real progress near the affected object, with programmatic state or an appropriate announcement. | A visual change is remote, delayed, temporary or easy to miss. Keep unresolved failures visible. |
| Perform a familiar action | A compact verb, or a recognizable symbol with an accessible name in an unmistakable context. | More than one outcome or recipient is plausible, stakes are high, or the icon is unfamiliar. Use a visible action name. |
| Find a destination | The destination's own heading or the specific object name. | Repeated links or row actions need context to distinguish them in a list or when read alone. Never fabricate distinct destinations for one target. |
| Prevent a mistake | A suitable control, safe default, example or short constraint adjacent to the field. | An exception changes the choice. Keep it visible before commitment. A placeholder disappears on entry. |
| Decide whether to proceed | A precise action with the affected item, scope, cost, sharing audience and recovery limit as relevant. | Use a focused confirmation only when interruption is warranted. Never hide material consequences in optional help. |
| Recover | Describe what happened, any fix the user can apply, and what is uncertain. Offer an available next action. | Distinguish failed items from the successful or unresolved subset. Do not display speculative causes, database locking or retry internals as ordinary task copy. |
| Diagnose | Keep authorized detail in support or developer views. | API names, identifiers or trace details are themselves the user's work. Protect sensitive data in both primary and expanded views. |

### Write for the language on screen

Keep one term per concept across navigation, feedback, help and notifications. A heading and nearby row can supply context that a standalone message must repeat. A test-only specimen can identify itself as such while preserving the length, count and wrapping conditions under test.

For **English**, prefer familiar verbs in controls and add an object when it disambiguates. “Send” can work in a message composer. “Request approval” and the later status “Awaiting approval” describe distinct moments. For deletion of a record of activity, “Clear history” can distinguish it from “Delete files”. Preserve product capitalization, singular/plural and dates for the locale.

For **Japanese**, use the selected `ask-japanese-writing` screen guidance. Check the target, implied subject, current status, scope and consequence in the rendered context. Do not force English verb order or convert every label into a sentence. For other languages use the product's local usage and verify that conditions, negation and supported actions survive translation.

## Ten decisions that shape the result

| Concern | How to apply it |
|---|---|
| 視覚的完成度 · Visual finish | Choose legible type roles, line length, leading, alignment anchors, spacing rhythm, palette, icon family and imagery for the task. Compare edges and optical balance at actual size. Give decoration a purpose. |
| レスポンシブ設計 · Responsive layout | Reorder and reflow by task dependency. Reserve space for persistent controls, device insets and the on-screen keyboard. Keep actions and their objects together. Preserve local scrolling where comparison needs it. |
| 情報伝達手段の選択 · Communication | Use the table above. Compare the result with and without explanatory copy. Restore any meaning lost by shortening, including accessible names and descriptions. |
| メンタルモデル · Mental models | Predict the user's expectation from comparable product behavior. If “Save” affects only one row or “Submit” only requests review, expose the scope where the expectation could diverge. |
| 認知特性 · Cognitive demands | Favor recognition over recall. Show the selected object and relevant context when changing steps. Reduce repeated input, unnecessary choices and distractions. Keep inspectable detail for expert comparisons. |
| 体感速度 · Perceived speed | Acknowledge accepted input promptly and keep layout stable. Show progress only when meaningful. Prevent unsafe duplicates. Motion can link cause, position and result. Support reduced motion without delaying the action or implying early success. |
| 作業の継続性 · Continuity | Preserve focus, place, filters and drafts across supported interruptions or warn before loss. Connect completion to the result and relevant continuation. Do not reset to an unrelated destination. |
| 国際化・言語表現 · Internationalization | Plan for text expansion, writing direction, long names, mixed scripts, locale-specific dates, units, number formats, line breaking and text composition. Keep data and its label together as space changes. |
| 信頼と倫理 · Trust and ethics | Make meaningful alternatives available. Avoid coerced consent, fake urgency and misleading defaults. Surface costs and audience before sharing. Distinguish confirmed success, confirmed failure and unknown outcomes. |
| ユーザビリティ評価 · Usability evaluation | Ask users to predict, try and explain the result without a hint when testing is authorized. Compare errors, time, backtracking and understanding for the intended task. Keep an expert walkthrough distinct from participant evidence. |

### Translate direction into a screen

- A comparison workspace benefits from aligned headers, values and units, stable row actions and visible filters. Equal-sized summary panels can force the user to memorize values between views. Preserve simultaneous comparisons at the chosen density.
- For a form, group fields by decision, keep labels visible while typing and make it clear which fields the commit affects. Use spacing and emphasis to distinguish the primary action from cancel and contextual alternatives.
- For an editorial or product page, decide what the opening viewport says and what earns the next scroll. Use content-specific imagery and type scale to establish a coherent rhythm. Inspect crop, loading, contrast over the image and the transition to the next section. A large title can be appropriate.
- When plausible alternatives differ materially, compare how they support the same task. Refine weak hierarchy or component relationships even if the current contract passes. Explain the reading or interaction effect of the observation.

### Business screens and available space

- **Start with the work.** For a recurring task, sketch the first record, comparison or editable field together with its controls. Then fit the page title, navigation, filters and actions around it. Count the combined height of global and local bars, including any sticky layers. Remove duplicate titles, decorative banners and excess padding before reducing control sizes. Keep the page identity, active scope and primary action easy to find. Align header content with the region it controls and group related actions instead of pushing them to opposite edges.
- **Size each region for its content.** After navigation, side panels and useful gutters, let a table, timeline or comparison use the remaining space when that reveals another column, prevents truncation or keeps related values together. A shared article `max-width` can waste both margins while the table scrolls. Constrain reading lines and short fields locally. Stop expanding when it separates labels from values or makes rows harder to track. Keep intentional space when more width would not help.

Judge the whole image, component finish and exercised task in context. Equal CSS padding, an unbroken label, a screenshot filename or a successful click each supports only a narrow claim. Check visible hierarchy and spacing on the image itself. Verify real focus changes, duplicate prevention, retained input, undo, state restoration and retry through the affected controls and resulting state. If a measurement or runtime is unavailable, identify the precise gap.

### Compose a screen around its subject

For a new surface or substantial redesign, use [visual direction](visual-direction.md) to choose a composition. Reuse the established direction for a small fix. Keep the decisive relationship, tradeoff and one observable check in the existing UX supplement. Keep dimension values, assets and domain rules with the project.

- **Show what changes the choice.** When a few alternatives need comparison, reveal the distinguishing values together. A compact picker can suit a long list. Keep display settings discoverable but behind the primary work when they compete with it. Settings may themselves be the task.
- **Give each cue one job.** In a ranking, bar length can show magnitude while a repeated name and accent connect the selected row to its detail. Show a changed value beside its previous value when the difference affects approval.
- **Carry the relationship through change.** A ranking can move its map below the rows while keeping the same place selected. A timeline can change its controls while preserving order, units and the selected instant. Preserve a way to act and return.
