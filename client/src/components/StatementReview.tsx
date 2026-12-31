import { useEffect, useMemo, useState } from "react";
import { MaterialIcon } from "@/components/MaterialIcon";
import {
  createStatementItem,
  EVIDENCE_STATUS_LABELS,
  findPotentialDiscrepancies,
  parseStatementLines,
  type EvidenceStatus,
  type StatementReviewItem,
} from "@/lib/statementReview";

const STATUS_OPTIONS = Object.entries(EVIDENCE_STATUS_LABELS) as Array<[EvidenceStatus, string]>;

function discrepancyReasonLabel(reason: "negation marker differs" | "numeric detail differs"): string {
  return reason === "negation marker differs" ? "negation wording differs" : "a number differs";
}

export function StatementReview({ initialTranscript, sourceName }: { initialTranscript: string; sourceName: string }) {
  const [items, setItems] = useState<StatementReviewItem[]>(() => parseStatementLines(initialTranscript));
  const [draft, setDraft] = useState("");
  const discrepancies = useMemo(() => findPotentialDiscrepancies(items), [items]);

  // A new recording or selected history item starts a clean review.
  useEffect(() => {
    setItems(parseStatementLines(initialTranscript));
    setDraft("");
  }, [initialTranscript, sourceName]);

  const updateItem = (id: string, patch: Partial<StatementReviewItem>) => {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
  };

  const addStatement = () => {
    const text = draft.trim();
    if (!text) return;
    const additions = parseStatementLines(text);
    setItems((current) => [...current, ...additions]);
    setDraft("");
  };

  const exportReview = () => {
    const report = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      recordingLabel: sourceName,
      reviewMethod: "Human-entered evidence notes and conservative wording discrepancy prompts; no lie/truth classification.",
      limitations: "Vocal stress does not establish truth or intent. A possible wording discrepancy is not proof of a factual contradiction or deception. Evidence status reflects the reviewer’s supplied sources only.",
      statements: items,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const safeName = sourceName.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "").slice(0, 48) || "truthvoice";
    anchor.href = url;
    anchor.download = `${safeName}-evidence-review.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="statement-review-title" className="mb-7 rounded-tv-inner bg-[color-mix(in_srgb,var(--md-surface-container)_58%,transparent)] p-4 ring-1 ring-[var(--md-outline-variant)]/55 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mono text-[10px] uppercase tracking-[0.18em] text-[var(--md-outline)]">Primary review</p>
          <h2 id="statement-review-title" className="m3-title mt-1 text-[var(--md-on-surface)]">Statement evidence review</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
            Compare each statement with independent sources. Voice patterns do not determine whether a claim is true.
          </p>
        </div>
        <span className="mono rounded-md bg-[var(--md-surface-container-high)] px-2 py-1 text-xs text-[var(--md-on-surface-variant)]">
          {items.length} {items.length === 1 ? "statement" : "statements"}
        </span>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-tv-inner border border-[var(--md-outline-variant)]/70 px-3 py-2.5 text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
        <MaterialIcon name="info" className="mt-0.5 shrink-0 tv-icon-sm text-[var(--md-primary)]" />
        <p>Evidence statuses are your notes, not automated fact checks. A challenged claim is not proof that the speaker knowingly lied. Review original context and source reliability.</p>
      </div>

      {discrepancies.length > 0 && (
        <div className="mt-4 rounded-tv-inner border border-[var(--md-outline)]/60 bg-[var(--md-surface-container-high)] px-3 py-3">
          <p className="m3-label flex items-center gap-2 text-[var(--md-on-surface)]">
            <MaterialIcon name="compare_arrows" className="tv-icon-sm" /> Possible wording discrepancies · {discrepancies.length}
          </p>
          <ul className="mt-2 space-y-2 text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
            {discrepancies.map((match) => {
              const firstIndex = items.findIndex((item) => item.id === match.firstId);
              const secondIndex = items.findIndex((item) => item.id === match.secondId);
              return (
                <li key={`${match.firstId}-${match.secondId}`}>
                  Line {firstIndex + 1} ↔ line {secondIndex + 1}: {match.reasons.map(discrepancyReasonLabel).join(" and ")}. Compare both with the full recording and sources; this prompt is not a finding of deception.
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {items.map((item, index) => (
          <article key={item.id} className="rounded-tv-inner bg-[var(--md-surface-container-low)] p-3 ring-1 ring-[var(--md-outline-variant)]/45 sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor={`statement-${item.id}`} className="mono text-xs font-medium text-[var(--md-on-surface-variant)]">Statement {index + 1}</label>
              <button
                type="button"
                onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
                aria-label={`Remove statement ${index + 1}`}
                className="m3-state-hover inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[var(--md-on-surface-variant)]"
              >
                <MaterialIcon name="close" className="tv-icon-xs" /> Remove
              </button>
            </div>
            <textarea
              id={`statement-${item.id}`}
              value={item.text}
              onChange={(event) => updateItem(item.id, { text: event.target.value })}
              rows={2}
              placeholder="Enter one statement or claim…"
              className="w-full resize-y rounded-md border border-[var(--md-outline-variant)] bg-transparent px-3 py-2.5 text-sm leading-relaxed text-[var(--md-on-surface)] outline-none focus:border-[var(--md-primary)]"
            />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-[var(--md-on-surface-variant)]">
                Evidence status
                <select
                  value={item.status}
                  onChange={(event) => updateItem(item.id, { status: event.target.value as EvidenceStatus })}
                  className="mt-1.5 min-h-10 w-full rounded-md border border-[var(--md-outline-variant)] bg-[var(--md-surface)] px-3 text-sm text-[var(--md-on-surface)] outline-none focus:border-[var(--md-primary)]"
                >
                  {STATUS_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="block text-xs text-[var(--md-on-surface-variant)]">
                Source or reference
                <input
                  value={item.source}
                  onChange={(event) => updateItem(item.id, { source: event.target.value })}
                  placeholder="URL, document, witness, or record"
                  className="mt-1.5 min-h-10 w-full rounded-md border border-[var(--md-outline-variant)] bg-transparent px-3 text-sm text-[var(--md-on-surface)] outline-none placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)]"
                />
              </label>
            </div>
            <label className="mt-3 block text-xs text-[var(--md-on-surface-variant)]">
              Reviewer note
              <textarea
                value={item.notes}
                onChange={(event) => updateItem(item.id, { notes: event.target.value })}
                rows={2}
                placeholder="What does the source actually establish? Note context or limitations."
                className="mt-1.5 w-full resize-y rounded-md border border-[var(--md-outline-variant)] bg-transparent px-3 py-2 text-sm leading-relaxed text-[var(--md-on-surface)] outline-none placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)]"
              />
            </label>
          </article>
        ))}
      </div>

      <div className="mt-4 rounded-tv-inner border border-dashed border-[var(--md-outline-variant)] p-3">
        <label htmlFor="add-statement" className="m3-label text-sm text-[var(--md-on-surface)]">Add a statement</label>
        <textarea
          id="add-statement"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={2}
          placeholder="Paste or type a statement; sentences become separate editable lines."
          className="mt-2 w-full resize-y rounded-md border border-[var(--md-outline-variant)] bg-transparent px-3 py-2.5 text-sm leading-relaxed text-[var(--md-on-surface)] outline-none placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)]"
        />
        <button type="button" onClick={addStatement} disabled={!draft.trim()} className="m3-full m3-state-hover mt-2 inline-flex min-h-10 items-center gap-2 border border-[var(--md-outline)] px-3 text-sm font-medium text-[var(--md-primary)] disabled:opacity-40">
          <MaterialIcon name="add" className="tv-icon-sm" /> Add line(s)
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--md-outline-variant)]/60 pt-3">
        <p className="max-w-xl text-[11px] leading-relaxed text-[var(--md-outline)]">Review notes stay in this tab until it closes. Export is manual and includes the transcript and your annotations; it never includes audio.</p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => { setItems([]); setDraft(""); }} disabled={!items.length && !draft} className="m3-state-hover min-h-10 rounded-md px-3 text-xs font-medium text-[var(--md-on-surface-variant)] disabled:opacity-40">Clear review</button>
          <button type="button" onClick={exportReview} disabled={!items.length} className="m3-full m3-state-hover inline-flex min-h-10 items-center gap-1.5 border border-[var(--md-outline)] px-3 text-xs font-medium text-[var(--md-primary)] disabled:opacity-40">
            <MaterialIcon name="download" className="tv-icon-xs" /> Export JSON
          </button>
        </div>
      </div>
    </section>
  );
}