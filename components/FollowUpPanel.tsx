"use client";

import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import type { DocumentExtraction } from "../lib/documentSegments";
import type { ResearchFile } from "./UploadPanel";
import type { DecisionContextData } from "./DecisionContext";
import {
  askFollowUp,
  FollowUpError,
  FollowUpHistoryItem,
  FollowUpResult,
  MAX_FOLLOW_UP_QUESTION_CHARS,
} from "../lib/followUpPipeline";
import type { AnalysisResult, EvidenceReference, StructuredClaim } from "../lib/evidenceModel";
import { CardTitle } from "./CardTitle";
import { EvidenceList } from "./EvidenceList";
import { QUESTION_STATUS_STYLES } from "./statusStyles";

type FollowUpTurn =
  | { id: string; question: string; status: "loading" }
  | { id: string; question: string; status: "complete"; result: FollowUpResult }
  | {
      id: string;
      question: string;
      status: "error";
      error: { title: string; description: string };
    };

const MAX_FOLLOW_UP_TURNS = 4;

function buildFollowUpHistory(turns: FollowUpTurn[]): FollowUpHistoryItem[] {
  return turns
    .filter(
      (turn): turn is Extract<FollowUpTurn, { status: "complete" }> => turn.status === "complete"
    )
    .slice(-2)
    .map((turn) => ({
      question: turn.question,
      answerSummary: [
        ...turn.result.explicitFindings.map((claim) => `Explicit: ${claim.text}`),
        ...turn.result.reasonableInferences.map((claim) => `Inference: ${claim.text}`),
        ...turn.result.notEstablished.slice(0, 2).map((item) => `Not established: ${item.text}`),
      ]
        .join(" ")
        .slice(0, 800),
    }));
}

function FollowUpClaimCard({
  claim,
  onSelect,
}: {
  claim: StructuredClaim;
  onSelect: (reference: EvidenceReference) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-sm font-medium leading-6 text-slate-900">{claim.text}</p>
      {claim.detail && <p className="mt-1 text-xs leading-5 text-slate-600">{claim.detail}</p>}
      <EvidenceList references={claim.evidence} onSelect={onSelect} showQuotations />
    </div>
  );
}

function FollowUpAnswer({
  result,
  onSelect,
}: {
  result: FollowUpResult;
  onSelect: (reference: EvidenceReference) => void;
}) {
  return (
    <div className="rounded-2xl rounded-bl-md border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Evidence-grounded follow-up
        </p>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            QUESTION_STATUS_STYLES[result.status]
          }`}
        >
          {result.status}
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-500">
        Retrieved {result.retrievedPassages.length} relevant passage(s) from{" "}
        {result.searchedSegmentCount} source segment(s). Only those passages were sent for this
        follow-up.
      </p>

      <div className="mt-4 space-y-4">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            What the documents explicitly say
          </h4>
          {result.explicitFindings.length > 0 ? (
            <div className="mt-2 space-y-2">
              {result.explicitFindings.map((claim) => (
                <FollowUpClaimCard key={claim.claimId} claim={claim} onSelect={onSelect} />
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs leading-5 text-slate-500">
              No explicit statement was supported by the retrieved passages.
            </p>
          )}
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-purple-700">
            What can reasonably be inferred
          </h4>
          {result.reasonableInferences.length > 0 ? (
            <div className="mt-2 space-y-2">
              {result.reasonableInferences.map((claim) => (
                <FollowUpClaimCard key={claim.claimId} claim={claim} onSelect={onSelect} />
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs leading-5 text-slate-500">
              No supported inference was drawn from the retrieved passages.
            </p>
          )}
        </div>

        {result.notEstablished.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-amber-700">
              What is not established by the available evidence
            </h4>
            <div className="mt-2 space-y-2">
              {result.notEstablished.map((item, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900"
                >
                  <p className="font-semibold">{item.text}</p>
                  {item.explanation && <p className="mt-1">{item.explanation}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {result.whatWouldHelp.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              What would help resolve this
            </h4>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-slate-600">
              {result.whatWouldHelp.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="mt-4 border-t border-slate-200 pt-3 text-[11px] leading-5 text-slate-500">
        Citations are deterministically checked against the retrieved passages:{" "}
        {result.validationReport.validReferences} valid, {result.validationReport.invalidReferences}{" "}
        invalid. This validates exact quotations, not logical entailment. Click a citation to inspect
        the source.
      </p>
    </div>
  );
}

export function FollowUpPanel({
  apiKey,
  decisionContext,
  analysisResult,
  corpus,
  onOpenSettings,
  onSelectCitation,
}: {
  apiKey: string;
  decisionContext: DecisionContextData;
  analysisResult: AnalysisResult;
  corpus: ResearchFile[];
  onOpenSettings?: () => void;
  onSelectCitation: (reference: EvidenceReference) => void;
}) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<FollowUpTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [quotaAcknowledged, setQuotaAcknowledged] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const extractions = corpus
    .filter(
      (file) =>
        file.selected &&
        file.status === "completed" &&
        file.extraction?.completed === true
    )
    .map((file) => file.extraction as DocumentExtraction);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;

    const trimmed = question.trim();
    if (!trimmed) {
      setFormError("Enter a follow-up question.");
      return;
    }
    if (trimmed.length > MAX_FOLLOW_UP_QUESTION_CHARS) {
      setFormError(`Keep the follow-up under ${MAX_FOLLOW_UP_QUESTION_CHARS} characters.`);
      return;
    }
    if (!quotaAcknowledged) {
      setFormError(
        "Confirm that you understand follow-up questions use your API key and consume additional Gemini quota."
      );
      return;
    }
    if (!apiKey) {
      setFormError("Add your Gemini API key in Settings before asking a follow-up.");
      return;
    }
    if (extractions.length === 0) {
      setFormError(
        "No analyzed source segments are available for follow-up. Return to the corpus and analyze documents first."
      );
      return;
    }

    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const history = buildFollowUpHistory(turns);
    setFormError(null);
    setLoading(true);
    setTurns((previous) =>
      [...previous, { id, question: trimmed, status: "loading" as const }].slice(
        -MAX_FOLLOW_UP_TURNS
      )
    );

    try {
      const result = await askFollowUp({
        question: trimmed,
        apiKey,
        decisionContext,
        analysisResult,
        extractions,
        history,
      });
      setTurns((previous) =>
        previous.map((turn) =>
          turn.id === id
            ? { id: turn.id, question: turn.question, status: "complete" as const, result }
            : turn
        )
      );
      setQuestion("");
    } catch (error) {
      const errorInfo =
        error instanceof FollowUpError
          ? { title: error.title, description: error.description }
          : {
              title: "Follow-up failed",
              description:
                "An unexpected error stopped the follow-up. No follow-up answer was shown. Try again or rephrase the question.",
            };
      setTurns((previous) =>
        previous.map((turn) =>
          turn.id === id
            ? { id: turn.id, question: turn.question, status: "error" as const, error: errorInfo }
            : turn
        )
      );
      setQuestion(trimmed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
      <CardTitle icon={<Sparkles className="h-5 w-5" />} title="Ask a follow-up about this decision" />
      <p className="text-sm leading-6 text-slate-600">
        Ask one focused question about the analyzed documents. InsightLens retrieves relevant source
        passages locally, then sends only those passages, their stable evidence IDs, the original
        decision context, existing analysis context, and your question to Gemini with your API key.
        This is not a general-purpose chatbot and does not automatically rerun the full analysis.
      </p>

      {!apiKey && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          <p className="font-semibold">A Gemini API key is required for follow-ups.</p>
          <p className="mt-1 text-xs">
            Add your own key in Settings. No shared key or fallback provider is used.
          </p>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="mt-3 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              Open Settings
            </button>
          )}
        </div>
      )}

      {apiKey && (
        <form onSubmit={handleSubmit} className="mt-4">
          <label htmlFor="follow-up-question" className="text-sm font-medium text-slate-800">
            Follow-up question
          </label>
          <textarea
            id="follow-up-question"
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
              if (formError) setFormError(null);
            }}
            maxLength={MAX_FOLLOW_UP_QUESTION_CHARS}
            rows={3}
            disabled={loading}
            placeholder="e.g., What notice period does the agreement require?"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm leading-6 text-slate-900 outline-none transition focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {question.length}/{MAX_FOLLOW_UP_QUESTION_CHARS} characters
            </span>
            <span>Only retrieved passages are sent; no automatic retries or fallback models.</span>
          </div>

          <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">
            Each follow-up uses your Gemini API key and the configured Gemini model and consumes
            additional Gemini quota. InsightLens cannot reliably determine whether your Google
            project has billing enabled, so follow-up usage is not guaranteed to be free. No paid
            fallback, hidden verification call, or automatic retry is used.
          </div>

          {!quotaAcknowledged && (
            <label className="mt-3 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm leading-6 text-slate-700">
              <input
                type="checkbox"
                checked={quotaAcknowledged}
                onChange={(event) => {
                  setQuotaAcknowledged(event.target.checked);
                  if (formError) setFormError(null);
                }}
                disabled={loading}
                className="mt-1 h-4 w-4 shrink-0 accent-blue-600"
              />
              <span>
                I understand follow-up questions use my Gemini API key and consume additional Gemini
                quota.
              </span>
            </label>
          )}

          {formError && (
            <p role="alert" className="mt-2 text-sm font-medium text-red-700">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !question.trim() || !quotaAcknowledged}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            {loading ? "Retrieving evidence and asking Gemini..." : "Ask follow-up"}
          </button>
        </form>
      )}

      {turns.length > 0 && (
        <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
          {turns.map((turn) => (
            <div key={turn.id} className="space-y-2">
              <div className="flex justify-end">
                <div className="max-w-[88%] rounded-2xl rounded-br-md bg-blue-600 px-4 py-2.5 text-sm leading-6 text-white">
                  {turn.question}
                </div>
              </div>
              {turn.status === "loading" && (
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                  Retrieving relevant source passages and asking Gemini...
                </div>
              )}
              {turn.status === "error" && (
                <div className="rounded-2xl rounded-bl-md border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800">
                  <p className="font-semibold">{turn.error.title}</p>
                  <p className="mt-1 text-xs leading-5">{turn.error.description}</p>
                </div>
              )}
              {turn.status === "complete" && (
                <FollowUpAnswer result={turn.result} onSelect={onSelectCitation} />
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
