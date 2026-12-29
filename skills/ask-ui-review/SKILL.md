---
name: ask-ui-review
description: Review a rendered screen, prototype, supplied screenshot or working UI for visual finish, usability, wording and behavior. 画面の見た目、使いやすさ、文言、操作結果を実物に即して検証する。
---

# Review the user interface

## Goal

Determine whether people can find the right action, predict its consequences, complete the task and trust the result. Report supported defects and evidence limits. Stay read-only for a review request. Use bundled guidance unless the user or project specifies another procedure. This supplement feeds the selected review workflow and has no merge authority.

## Process

1. **Identify the evidence.** Obtain the raw task, exact artifact or URL, revision or observation time, relevant states and access limits. Reserve the design rationale, comparison labels and intended answers for after the first reading. Respect safety constraints throughout. For nontrivial delivery, an independent review requires a separate reviewer without the implementation conversation or expected verdict. A second pass by the builder is self-review. Record which happened.
2. **Inspect before reading the explanation.** View the image itself. Identify what draws attention first, what belongs together, which information competes and what appears actionable. Record that first reading, including uncertain answers, before looking at any model response or design explanation. Then examine representative components closely, including a relevant narrow layout and long content. On business screens, inspect header space and unused margins in short and wide windows. Review the wording alongside actual values and state. Use [review questions](references/review-questions.md) for the affected task, including graphics and motion when present. A static image can support a visual finding even without private product documents.
3. **Make a prediction, then operate.** Try to locate the intended choice before using any test selector or walkthrough. Name the expected effect, target and extent. When two controls compete, predict each result from the same starting state. For a reading page, identify the subject and where the next section leads. Where authorized, exercise the primary path and a relevant boundary such as cancellation, failure or re-entry. Check what someone could tell before acting separately from what the operation actually did. Compare the visible result with the underlying state. Check equivalent input and accessible paths. Use test data and permitted actions. Do not submit real transactions to gather evidence.
4. **Check the judgment against the product.** Compare the recorded reading and observed result with the adopted decisions. Respect the product’s terminology, design system and contract. Check the active adapter's `selected_skills` before consulting ASK skills. Where selected, consult `ui-ux-design` for applicable obligations and `ask-japanese-writing` for Japanese, including short labels and state feedback. A contract can miss a visible defect. A private requirement or implementation cause cannot be inferred from appearance.
5. **Classify the result.** Keep visual finish, task usability, wording and functional behavior distinct. Assess impact at the point of decision. A working click cannot offset a false success message or a visually obscured control. Separate contract violations, observable design weaknesses and optional alternatives. Do not create findings to satisfy a quota. Link each mismatch to the decision that needs revision and a discriminating recheck. If a pattern repeats, check another instance before assigning scope. Recheck affected scenarios on the exact revised artifact after repairs. Retain earlier failures and unresolved gaps.

## Output

Attribute an independent review only to an actual separate reviewer and an assessment tied to the inspected revision. Reading this procedure does not establish independence. Do not invent a reviewer or a completed check.

For each material finding record location and state, observation, consequence for the reader or task, evidence and a concrete repair condition. Use the active review format and its statuses. Feed findings into `review-output-quality` when that gate applies. Combine overlapping findings and retain unmet observations. Within each dimension, distinguish supported passes, failures, unverified checks and inapplicable criteria with reasons. Report material defects even when evidence is also missing. Without defects, missing required evidence still precludes a verified result. Limit positive claims to the inspected scope. No second approval or automatic redesign.

State the inspected scope, independence and limits. A saved screenshot without image inspection, source alone or an automated test cannot establish visual quality. Screenshots do not prove focus movement, real submission, persistence or recovery. Lack of a runnable target limits dynamic conclusions. If there is no observable artifact, name the missing evidence. Skip absent optional aids. For required missing ASK skills report `capability_missing` only for the dependent work and identify a setup option such as `daily`.
