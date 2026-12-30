#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DEFAULT_LEDGER = "docs/ai/improvement-ledger.md";
const HEADER = [
  "ID",
  "Source",
  "Finding",
  "Category",
  "Evidence",
  "Impact",
  "Severity",
  "Urgency",
  "Decision",
  "Recommended action",
  "Prevention target",
  "Repeat pattern",
  "Proposed rule or check",
  "Scope",
  "Owner",
  "Status",
  "Created date",
  "Refresh date",
  "Close condition",
];
const OPEN_SECTION = "Open Improvement Items";
const STATUS_METRIC_MAP = {
  detected: "debt_items_detected",
  recorded: "debt_items_recorded",
  open: "debt_items_recorded",
  triaged: "debt_items_recorded",
  accepted: "debt_items_accepted",
  planned: "debt_items_planned",
  in_progress: "debt_items_in_progress",
  resolved: "debt_items_resolved",
  converted_to_rule: "debt_items_converted_to_rule",
  converted_to_check: "debt_items_converted_to_check",
  wont_fix: "debt_items_wont_fix",
  stale: "stale_debt_items",
};

function parseArgs(argv) {
  const args = {
    ledger: DEFAULT_LEDGER,
    candidates: "",
    write: false,
    markStale: false,
    json: false,
    taskId: process.env.AI_TASK_ID || "",
    eventStore: "",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--ledger") {
      args.ledger = argv[++i];
    } else if (arg === "--candidates") {
      args.candidates = argv[++i];
    } else if (arg === "--write") {
      args.write = true;
    } else if (arg === "--mark-stale") {
      args.markStale = true;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--task-id") {
      args.taskId = argv[++i];
    } else if (arg === "--event-store") {
      args.eventStore = argv[++i];
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

function printHelp() {
  console.log(`Usage: node scripts/ai-ledger-refresh.mjs [options]

Options:
  --ledger <path>       Improvement ledger markdown. Defaults to docs/ai/improvement-ledger.md.
  --candidates <path>   JSON array of ledger candidates. Convert review findings first.
                        Each item needs finding and evidence text unless skipped by current_pr_blocker: true.
  --write               Write candidate appends and stale status changes. Default is dry-run.
  --mark-stale          Mark overdue active rows stale when --write is set.
  --json                Print JSON summary.
  --task-id <id>        Optional task ID for metrics event.
  --event-store <path>  Optional JSONL event store for a ledger_refresh metrics event.
`);
}

function splitMarkdownTableRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|")) return [];
  return trimmed.replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/u).map((cell) => cell.trim());
}

function isSeparator(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function normalize(value) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function parseLedger(text) {
  const lines = text.split(/\r?\n/);
  const rows = [];
  let section = "";
  for (let index = 0; index < lines.length; index += 1) {
    const heading = lines[index].match(/^##\s+(.+?)\s*$/);
    if (heading) {
      section = heading[1];
      continue;
    }
    const cells = splitMarkdownTableRow(lines[index]);
    if (cells.length === 0 || !HEADER.every((field) => cells.map(normalize).includes(normalize(field)))) {
      continue;
    }
    let rowIndex = index + 1;
    if (isSeparator(splitMarkdownTableRow(lines[rowIndex] || ""))) {
      rowIndex += 1;
    }
    while (rowIndex < lines.length && lines[rowIndex].trim().startsWith("|")) {
      const rowCells = splitMarkdownTableRow(lines[rowIndex]);
      if (!isSeparator(rowCells) && rowCells.some(Boolean)) {
        const values = {};
        cells.forEach((field, fieldIndex) => {
          values[field] = rowCells[fieldIndex] || "";
        });
        rows.push({ line: rowIndex, section, values });
      }
      rowIndex += 1;
    }
  }
  return { lines, rows };
}

function statusOf(row) {
  return row.values.Status || "unknown";
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function staleCandidates(rows, today) {
  return rows.filter((row) => {
    const status = statusOf(row);
    const refreshDate = row.values["Refresh date"];
    return refreshDate && refreshDate < today && !["resolved", "converted_to_rule", "converted_to_check", "wont_fix", "stale"].includes(status);
  });
}

function countsByStatus(rows) {
  const counts = {};
  for (const row of rows) {
    const status = statusOf(row);
    counts[status] = (counts[status] || 0) + 1;
  }
  return counts;
}

function readCandidates(path, rows) {
  const input = path ? JSON.parse(readFileSync(resolve(path), "utf8")) : [];
  if (!Array.isArray(input)) {
    throw new Error("--candidates must point to a JSON array");
  }
  const used = new Set(rows.map(row => row.values.ID));
  let next = 1;
  for (const id of used) {
    if (/^IMP-\d{4}$/u.test(id)) next = Math.max(next, Number(id.slice(4)) + 1);
  }
  const candidates = input.filter((candidate, index) => {
    const location = `--candidates[${index}]`;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new Error(`${location} must be a ledger candidate object`);
    }
    if (Object.hasOwn(candidate, "merge_blocker")) {
      throw new Error(`${location} contains review field merge_blocker. Convert review findings to ledger candidates first.`);
    }
    if (Object.hasOwn(candidate, "current_pr_blocker") && typeof candidate.current_pr_blocker !== "boolean") {
      throw new Error(`${location}.current_pr_blocker must be a boolean`);
    }
    if (candidate.current_pr_blocker) return false;
    for (const field of ["finding", "evidence"]) {
      if (typeof candidate[field] !== "string" || !candidate[field].trim()) {
        throw new Error(`${location}.${field} must be non-empty text`);
      }
    }
    if (Object.hasOwn(candidate, "severity") && !["critical", "high", "medium", "low"].includes(candidate.severity)) {
      throw new Error(`${location}.severity must be a ledger severity (critical, high, medium or low)`);
    }
    if (Object.hasOwn(candidate, "id")) {
      if (typeof candidate.id !== "string" || !/^IMP-\d{4}$/u.test(candidate.id) || used.has(candidate.id)) {
        throw new Error(`${location}.id must be an unused IMP-0000 style ID`);
      }
      used.add(candidate.id);
    }
    return true;
  });
  // Reserve the entire batch before assigning IDs, even for a preview.
  for (const candidate of candidates) {
    if (candidate.id) continue;
    do {
      if (next > 9999) throw new Error("--candidates: no remaining four-digit improvement ID");
      candidate.id = `IMP-${String(next++).padStart(4, "0")}`;
    } while (used.has(candidate.id));
  }
  return { candidates, blockersSkipped: input.length - candidates.length };
}

function candidateToRow(candidate) {
  const values = {
    ID: candidate.id,
    Source: candidate.source || "review",
    Finding: candidate.finding || "",
    Category: candidate.category || "technical_debt",
    Evidence: candidate.evidence || "",
    Impact: candidate.impact || "",
    Severity: candidate.severity || "medium",
    Urgency: candidate.urgency || "backlog",
    Decision: candidate.decision || "backlog",
    "Recommended action": candidate.recommended_action || "",
    "Prevention target": candidate.prevention_target || "no prevention needed",
    "Repeat pattern": candidate.repeat_pattern || "",
    "Proposed rule or check": candidate.proposed_rule_or_check || "",
    Scope: candidate.scope || "",
    Owner: candidate.owner || "unassigned",
    Status: candidate.status || "triaged",
    "Created date": candidate.created_date || todayIso(),
    "Refresh date": candidate.refresh_date || candidate.created_date || todayIso(),
    "Close condition": candidate.close_condition || "",
  };
  return `| ${HEADER.map((field) => escapeCell(values[field] || "")).join(" | ")} |`;
}

function escapeCell(value) {
  return String(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function appendCandidates(text, candidates) {
  if (candidates.length === 0) {
    return text;
  }
  const parsed = parseLedger(text);
  const headingIndex = parsed.lines.findIndex((line) => line.trim() === `## ${OPEN_SECTION}`);
  if (headingIndex === -1) {
    throw new Error(`Ledger is missing section: ${OPEN_SECTION}`);
  }
  let sectionEnd = headingIndex + 1;
  while (sectionEnd < parsed.lines.length && !parsed.lines[sectionEnd].startsWith("## ")) {
    sectionEnd += 1;
  }
  let insertIndex = sectionEnd;
  while (insertIndex > headingIndex && parsed.lines[insertIndex - 1].trim() === "") {
    insertIndex -= 1;
  }
  parsed.lines.splice(insertIndex, 0, ...candidates.map(candidateToRow));
  return parsed.lines.join("\n");
}

function markRowsStale(text, staleRows) {
  if (staleRows.length === 0) return text;
  const parsed = parseLedger(text);
  for (const stale of staleRows) {
    const line = parsed.lines[stale.line];
    const cells = splitMarkdownTableRow(line);
    const statusIndex = HEADER.indexOf("Status");
    cells[statusIndex] = "stale";
    parsed.lines[stale.line] = `| ${cells.join(" | ")} |`;
  }
  return parsed.lines.join("\n");
}

function debtMovementDelta({ candidates, staleRowsMarked }) {
  const movement = {
    debt_items_detected: candidates.length,
    debt_items_recorded: candidates.length,
  };
  for (const candidate of candidates) {
    const status = candidate.status || "triaged";
    const metric = STATUS_METRIC_MAP[status];
    if (metric && metric !== "debt_items_recorded") {
      movement[metric] = (movement[metric] || 0) + 1;
    }
  }
  if (staleRowsMarked > 0) {
    movement.stale_debt_items = (movement.stale_debt_items || 0) + staleRowsMarked;
  }
  return Object.fromEntries(Object.entries(movement).filter(([, value]) => value > 0));
}

function inventorySnapshotFromCounts(counts) {
  const snapshot = {};
  for (const status of ["detected", "recorded", "open", "triaged", "accepted", "planned", "in_progress", "resolved", "converted_to_rule", "converted_to_check", "wont_fix", "stale"]) {
    if (counts[status] > 0) {
      snapshot[status] = counts[status];
    }
  }
  return snapshot;
}

function writeMetricsEvent(eventStore, taskId, movement, inventorySnapshot, ledgerPath) {
  if (!eventStore || !taskId) return;
  const now = new Date().toISOString();
  const event = {
    schema_version: "1.0.0",
    event_id: `evt:${now}:ledger-refresh`,
    task_id: taskId,
    task_type: "ledger_refresh",
    occurred_at: now,
    skills_used: ["improvement-ledger", "skill-adoption-metrics"],
    outcome_metrics: { task_completed: true },
    verification_metrics: {},
    debt_movement_metrics: movement,
    debt_inventory_snapshot: inventorySnapshot,
    evidence_references: [ledgerPath],
    privacy_note: {
      raw_prompts_stored: false,
      secrets_stored: false,
      customer_data_stored: false,
      personal_data_stored: false,
      external_publication: false,
      note: "Ledger movement delta and inventory snapshot only; full findings remain in the project-local ledger.",
    },
  };
  mkdirSync(dirname(resolve(eventStore)), { recursive: true });
  writeFileSync(resolve(eventStore), `${JSON.stringify(event)}\n`, { flag: "a" });
}

function renderText(summary) {
  return `Improvement ledger refresh:
- Ledger: ${summary.ledger}
- Mode: ${summary.write ? "write" : "dry-run"}
- Rows reviewed: ${summary.rows_reviewed}
- Candidates added: ${summary.candidates_added}
- Current-PR blockers skipped: ${summary.current_pr_blockers_skipped}
- Stale candidates: ${summary.stale_candidates.length}
- Stale rows marked: ${summary.stale_rows_marked}
- Status counts: ${Object.entries(summary.status_counts).map(([status, count]) => `${status}=${count}`).join(", ") || "none"}
- Debt movement delta: ${Object.entries(summary.debt_movement_metrics).map(([metric, count]) => `${metric}=${count}`).join(", ") || "none"}
- Metrics event: ${summary.metrics_event_written ? "written" : "not written"}
`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const ledgerPath = resolve(args.ledger);
  if (!existsSync(ledgerPath)) {
    throw new Error(`Ledger not found: ${args.ledger}`);
  }
  const original = readFileSync(ledgerPath, "utf8");
  const parsed = parseLedger(original);
  const today = todayIso();
  const stale = staleCandidates(parsed.rows, today);
  const { candidates, blockersSkipped } = readCandidates(args.candidates, parsed.rows);

  let nextText = original;
  if (args.write) {
    // Stale line numbers refer to the original ledger, before any insertions.
    if (args.markStale) {
      nextText = markRowsStale(nextText, stale);
    }
    nextText = appendCandidates(nextText, candidates);
    if (nextText !== original) {
      writeFileSync(ledgerPath, nextText.endsWith("\n") ? nextText : `${nextText}\n`);
    }
  }

  const refreshedRows = parseLedger(nextText).rows;
  const statusCounts = countsByStatus(refreshedRows);
  const staleRowsMarked = args.write && args.markStale ? stale.length : 0;
  const movement = debtMovementDelta({
    candidates: args.write ? candidates : [],
    staleRowsMarked,
  });
  const inventorySnapshot = inventorySnapshotFromCounts(statusCounts);
  const metricsEventWritten = Boolean(args.eventStore && args.taskId);
  if (metricsEventWritten) {
    writeMetricsEvent(args.eventStore, args.taskId, movement, inventorySnapshot, args.ledger);
  }

  const summary = {
    ledger: args.ledger,
    write: args.write,
    rows_reviewed: parsed.rows.length,
    candidates_added: args.write ? candidates.length : 0,
    candidates_pending: args.write ? 0 : candidates.length,
    current_pr_blockers_skipped: blockersSkipped,
    stale_candidates: stale.map((row) => ({ id: row.values.ID, line: row.line + 1, refresh_date: row.values["Refresh date"] })),
    stale_rows_marked: staleRowsMarked,
    status_counts: statusCounts,
    debt_movement_metrics: movement,
    debt_inventory_snapshot: inventorySnapshot,
    metrics_event_written: metricsEventWritten,
  };

  console.log(args.json ? JSON.stringify(summary, null, 2) : renderText(summary).trimEnd());
}

try {
  main();
} catch (error) {
  console.error(`ai-ledger-refresh failed: ${error.message}`);
  process.exit(1);
}
