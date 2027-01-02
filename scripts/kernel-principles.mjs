// Evaluation-only projection. No Skill procedures, installation or execution.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export const KERNEL_PRINCIPLES_ID = "kernel_principles_v1";
export const KERNEL_PRINCIPLES_SOURCE_DIGEST = "sha256:48e540b4c54662b8959677d980d1bcc9de4d00fc2ca04cb4df22606db83603b9";
// Retain the reviewed 5f36081 source for replay; new sources never inherit a seal.
const reviewedSourceRevisions = new Map([
  ["sha256:173b0ae1cbb3a92cb434b60c5d233dbd0e2b68b75be9732818d8b53cbb3b5d6c", 1],
  ["sha256:9246ccde37219850da235544c158100efd0b473112ad59c7b692fc930e4538ee", 2],
  // Reviewed addition: section 7.6 is opt-in persistence procedure, not a
  // dependency-free engineering principle. Keep its commands out of this condition.
  ["sha256:8d67bf4adc14a3887f0b2a6707c0467fc099e8d71e738398a8e1367827517c51", 3],
  // New source revision: selective investigation, scoped blockers and outcome checks.
  // Extraction boundaries are unchanged; historical sources retain their own identities.
  ["sha256:b32619ee2ec91361577956476a84588904e021b14ef0d77b081a739535ab1481", 4],
  // Reviewed independent expectations, bounded evidence reuse and simple-task proportionality.
  ["sha256:6e28a7f89a1fb1f2454014f3ef38b89c076de9a68e9ec63b340655bebf7ed9f3", 5],
  // Section 2 adds source tracing for material decisions. Maps remain optional.
  ["sha256:99f857623ed98f4315032bc2fdd248160a57d8c3dba2972e3c2dc79d63312f38", 6],
  // Sections 8 and 10 change routing and reporting only. Both stay excluded.
  ["sha256:14d169d2bf0b54cf47da80d8ab71fc465e91929285c51c784906ea72d9ef7506", 7],
  // Section 8 clarifies ASK selection and optional project skills. Neither is a principle.
  ["sha256:26c3174a4308dab8429174eec20ba10f51394b1fad0eb572d9da7ec448e100fd", 8],
  // Reader-facing Skill routing follows the selected section 0 paragraphs and updates excluded section 8.
  ["sha256:78d8420ccbf91c562d437c4ee05e76db1798c6d0a907ef698d18a426053cdcfd", 9],
  // The bundled guidance default only affects the excluded reader-facing routing in section 0.
  ["sha256:caa09a7969f0a26d7f1d4d884c6ac26e66304d51dd8f4e433c20b9c94b7ed4ad", 10],
  // Compact profile selection is confined to excluded section 8.
  ["sha256:bac48a15b0010d847860252ba2299c1cc07f11e6de30f86834c6c92fc86c1eba", 11],
  // Section 7.7 is a project-specific procedure. It adds no principles or dependencies.
  ["sha256:62a47d65ea5e10206e3432d0cc59c12cb5d3b9e194bcd893fb1060d9d391fd8d", 12],
  // Project paths and context selection are confined to excluded section 7.7.
  ["sha256:618a293540bbbc3591adce88013671009049cf198450de0ff9bdc77967d9d19d", 13],
  // Section 7.7 links the project Wiki to existing local records. Its selection stays unchanged.
  ["sha256:811e9990556e1aa4043e59112dde8d144e298a9106ad6b00dbd47bb4e9e54400", 14],
  // Topic capture and follow-through affect only the excluded project workflow in section 7.7.
  [KERNEL_PRINCIPLES_SOURCE_DIGEST, 15],
]);
const hash = value => `sha256:${createHash("sha256").update(value).digest("hex")}`;

/** Two closed three-condition sets; absent selection preserves legacy plans. */
export function comparisonConditions(kernelCondition = "kernel_only") {
  assert.ok(["kernel_only", KERNEL_PRINCIPLES_ID].includes(kernelCondition), "unknown kernel condition");
  return ["plain", kernelCondition, "full_ask"];
}

// The complete source seal catches new rules even in excluded paragraphs.
// Updating it requires reviewing the mapping, not blindly refreshing a digest.
export function renderKernelPrinciples(source) {
  const sourceDigest = hash(source);
  const rendererRevision = reviewedSourceRevisions.get(sourceDigest);
  assert.ok(rendererRevision, "kernel principles canonical source changed; review extraction boundaries");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(source);
  const sections = new Map(text.split("\n## ").slice(1).map(section => {
    const newline = section.indexOf("\n");
    return [section.slice(0, newline), section.slice(newline + 1).trim()];
  }));
  const included = [];
  function pick(section, paragraphIndexes = null) {
    assert.ok(sections.has(section), `missing principles section: ${section}`);
    included.push({ section, paragraphs: paragraphIndexes ?? "all" });
    const body = sections.get(section);
    return `## ${section}\n\n${paragraphIndexes === null ? body : paragraphIndexes.map(index => {
      const paragraph = body.split("\n\n")[index];
      assert.ok(paragraph, `missing principles paragraph: ${section}:${index}`);
      return paragraph;
    }).join("\n\n")}`;
  }
  const body = [
    "# K-principles evaluation candidate v1",
    "This candidate contains basic engineering principles extracted from the canonical Kernel. It is a distinct evaluation condition, not the legacy Kernel, Full ASK or a standalone product commitment.",
    "Formal ASK proof selection, session-state serialization, control envelopes, Skill routing and specialized procedures are not provided. Do not claim those protocols or Skills ran. If an explicitly required formal or specialized procedure is unavailable, stop its dependent work as capability_missing; report what is missing and the next required capability. The principles below still govern ordinary scoped implementation and trivial work.",
    pick("Operating intent"),
    pick("0. Task classification", [0, 2]),
    // Only the first sentence is a basic rule; the second invokes Skills.
    sections.get("0. Task classification").split("\n\n")[3].split(". ")[0] + ".",
    pick("1. Truth model", [1, 2, 3]),
    ...["2. Repository first", "3. Scope discipline", "4. Safety and external effects", "5. Smallest valid change", "6. Assumption handling"].map(section => pick(section)),
    pick("7. Verification first", [0, 2, 3, 4]),
    pick("7.5 Session state", [1, 2]),
    pick("9. Anti-rationalization rules"),
    "Report the actual change boundary, exact checks and observed results, supporting evidence, assumptions and remaining limitations. Preserve useful continuation context when needed without claiming a formal state or control protocol.",
  ].join("\n\n") + "\n";
  assert.ok(!/(?:skills|docs|schemas|scripts)\/|SKILL\.md|ask\.[a-z-]+@|`(?:operating-mode-router|skill-router|controlled-implementation|test-first-verification|risk-gate|evidence-ledger)`/u.test(body), "external principles dependency");
  included.push({ section: "0. Task classification", paragraphs: [3], part: "first sentence" });
  return { body, generation: { id: KERNEL_PRINCIPLES_ID, renderer_revision: rendererRevision, source_path: "AGENTS.md",
    source_digest: sourceDigest, generated_digest: hash(body), included,
    excluded: ["AGENTS preamble", "0:mode router and Skill invocation", "1:machine-readable contract reference", "7:formal proof policy", "7.5:formal state contract reference", ...(rendererRevision >= 3 ? ["7.6:opt-in finding capture procedure"] : []),
      ...(rendererRevision >= 12 ? ["7.7:project development history"] : []), "8:Skill routing", "10:formal output protocols"],
    dependencies: [], supported_task_classes: ["implementation", "trivial"] } };
}

/** Availability of this exact generated entry, never model compliance or Skill availability. */
export function principlesCapability(source, body, generation, taskClass) {
  const expected = renderKernelPrinciples(source);
  assert.equal(body, expected.body, "kernel principles generated bytes changed");
  assert.deepEqual(generation, expected.generation, "kernel principles generation identity changed");
  const missing = expected.generation.supported_task_classes.includes(taskClass) ? [] : [`principles unsupported task class: ${taskClass}`];
  return { status: missing.length ? "capability_missing" : "available", required: ["sealed canonical source", "exact generated principles", "closed dependency-free projection", "supported task class"],
    available: [{ name: KERNEL_PRINCIPLES_ID, origin: "verified_canonical_principles_projection", digest: generation.generated_digest }], missing };
}
