# A local architecture model

The file is a derived index for a particular question. Start with the [small reservation example](last-seat.json). Its sources are deliberately fictional. Use real repository paths and review every claim before binding an actual model. A brief explanation or a code-free design can stay in the conversation. Use a design preview for proposals without a Git repository.

## Write only the needed slice

Use the existing project convention. If an adopted project has none, keep the model at `docs/architecture/model.json`, the authored guide in the sibling README and generated Markdown in `views/`. Exclude model and generated views from the inputs. Store no document bodies, prompts, personal data, credentials, private addresses or execution logs in the index.

| Part | How to author it |
| --- | --- |
| Identity | Set `contract` to `ask.architecture-model@2.0.0`. Set project, title, purpose, language (ja or en) and a versioned profile. Bump the profile for a change in discovery conventions. |
| Scopes | Use stable IDs, literal repository-relative file or directory names in `include`, exclusions with a reason, and a sentence in `boundary` describing coverage and external limits. Include relevant contracts, build settings, test definitions and decision records. A shared input can belong to several scopes. Never scan an entire checkout by default. |
| Claims | Choose the kind and authority by the claim being made. Give each claim a scope and the existing evidence status. Each source identifies a role, a path, a one-based line and optional inclusive end and text anchor. A test definition is distinct from an execution record. |
| Structure | Define people, systems, containers and selected components. A container belongs to a system and a component to a container. A system-only view can describe a client library without inventing processes. Give each edge a direction, kind and verb. Reuse IDs across moves only if responsibility is unchanged. |
| Scenarios | List connected relationship IDs in traversal order and record the input, condition and result. Keep different outcomes in separate scenarios. Every deployment edge must occur in a scenario. Name the environment in each such scenario. Use separate edges and claims for different environments. A placement or run cited in a scenario result or comparison must belong to that same environment. Cite configuration for static placement and an execution record for observed placement. Keep unsupported placement Unknown. |
| Comparisons | Link one scenario to applicable claim IDs, a responsible owner and the next check. Compare the same input and boundary. Use matching controlled `outcome` labels only when the source meanings are directly comparable. Optional `gap` records independently established discrepancies. Report remaining uncertainties in `unknowns`. |

An intended claim needs a requirement, spec, ADR or contract. Actual claims need code, configuration or a static contract. Proposals remain Hypothesis or Unknown, even when based on a verified constraint. An observed execution needs a real execution source. Check the matching run, revision, environment, input and reached assertions directly. Unknown is allowed when an authority or source is missing. Do not turn a missing link into evidence of absence.

For a JSON spec or index, attach `spec_ref` with the existing `artifact_id`, `item_id` and positive `observed_revision`. Resolve one item by artifact and item ID before checking the revision. An index item needs its own `status: accepted` for established intent. A direct spec may declare that status on the document or item, with no conflicting status. Keep unresolved intent `Unknown`. A checked reference does not independently establish the agreement or the freshness of the index itself. For other sources use a line and anchor and resolve the authoritative reference directly. Do not create spec IDs just for this map.

## Name a responsibility

Within each project and table use `<domain>__<subject>--<kind>[-<qualifier>]` (semantic-id/1). For example, `reservation__last-seat--scenario-race` names the simultaneous booking scenario. Use lowercase English words separated by single hyphens. Each word starts with a letter and can contain meaningful digits. A complete ID is at most 96 characters. Use `scope`, `claim`, the element's `type`, `relationship`, `scenario` or `comparison` for the corresponding table. A claim's status and a relationship's interaction kind stay in their own fields. For a spec, use an ID such as `reservation__last-seat--specification` and a local item such as `no-overbooking`.

Check the current source and IDs first. Keep an ID through moves and title changes. On the latest base, consolidate identical contributions and resolve conflicting definitions with the owner. Distinguish responsibilities by meaning, never by appending a sequence number. Use explicit links for all relationships.

## Check and update

Use Node.js 24 and local Git. Run from the source checkout or use the selected adapter's sibling `references` directory. The CLI resolves its trusted schema engine from its own installation. It never imports application code from `--repo`.

```sh
tool=skills/architecture-modeling/references/architecture-model.mjs
out=$(mktemp -d)
node "$tool" bind draft.json --repo . > "$out/model.json"
node "$tool" check "$out/model.json" --repo .
node "$tool" check "$out/model.json" --repo . --path src/action
node "$tool" render "$out/model.json" --repo . > "$out/view.md"
node "$tool" diff docs/architecture/model.json "$out/model.json"
```

Use paths that exist in the selected project. Never redirect output over the input or hand-edited notes. Compare the draft against the original, then replace only the authorized model and generated sections. The CLI writes to stdout. A nonzero exit invalidates the corresponding currentness claim. A stale render is diagnostic only. A scope check covers the requested file's scopes, not arbitrary consumers.

- Binding records the repository identity, HEAD and tree, content hashes, the profile, a digest of the generator, views, schema and validator, and time for each scope. A GitHub origin identifies a shared repository. Without one, the tool uses a hash of the local root and a moved checkout needs fresh review. Tracked and non-ignored untracked files count. Directly inspect ignored, dynamic or external inputs beyond that boundary.
- An unchanged input set can survive an unrelated commit. Worktree sources use a content fingerprint and never receive commit links. Review moves, deletions, additions, changed contracts, source ranges and affected relationships. Remove only the reviewed scope's `snapshot` from the draft, revise its claims and links, and bind again. Other snapshots are checked and retained. A changed generation profile requires rechecking all affected scopes. Time does not affect the comparison.
- For `guide MODEL GUIDE`, supply a committed structure at the exact guide revision. Optional element `links` contain a zero-based flow index and target node ID. Pipe the projected JSON through the existing local guide renderer to validate all original source references. Do not map an uncommitted change or proposal to a committed node.
- Unknown, stale, partial, missing or contradictory references call for direct inspection. The CLI checks structural consistency and reports explicit comparable differences. It cannot infer business intent, semantic equivalence, completeness or execution success. Stop using an outdated view without deleting authored sources or changing release gates.
- The diff lists changes to the relative reading order of existing IDs in metadata, for example `scenarios.order`. Additions and removals are reported separately.

If the same responsibility genuinely needs a new ID, change its definition and references together. To compare two individually valid models, pass `diff before.json after.json --renames names.json`. Each entry pairs one removed and one added ID of the same table and type and explains their identity.

```json
[{"table":"elements","from":"reservation__browser--container","to":"reservation__client--container","reason":"Both identify the booking client that shows seat availability."}]
```

The diff reports these pairs under `renamed` and lists content changes separately under `changed`. A comparison never changes source files or permits outdated references. For a split or a new responsibility, leave the rows as separate removals and additions.
