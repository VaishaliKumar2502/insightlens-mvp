"use client";

import React, { useState } from "react";
import {
  BadgeCheck,
  Brain,
  Database,
  Download,
  FileText,
  Gauge,
  GitBranch,
  Layers3,
  ListChecks,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import type { CoverageManifest, DocumentSegment } from "../lib/documentSegments";
import type { ReadinessState } from "../lib/analysisSchema";
import type { ResearchFile } from "./UploadPanel";
import type { DecisionContextData } from "./DecisionContext";
import {
  AnalysisResult,
  ClaimStatus,
  EvidenceReference,
  QuestionResult,
  StructuredClaim,
} from "../lib/evidenceModel";
import {
  BLOCKER_CATEGORY_LABELS,
  CLAIM_KIND_LABELS,
  READINESS_LABELS,
  RELATIONSHIP_LABELS,
} from "../lib/displayLabels";
import { exportDecisionBriefPdf } from "../lib/decisionBriefPdf";
import { CardTitle } from "./CardTitle";
import { EvidenceList } from "./EvidenceList";
import { FollowUpPanel } from "./FollowUpPanel";
import { QUESTION_STATUS_STYLES } from "./statusStyles";

interface ResultsScreenProps {
  analysisResult: AnalysisResult | null;
  corpus: ResearchFile[];
  coverageManifest?: CoverageManifest | null;
  apiKey: string;
  decisionContext: DecisionContextData;
  onBack: () => void;
  onOpenSettings?: () => void;
}

const CLAIM_STATUS_STYLES: Record<ClaimStatus, string> = {
  "source-linked": "border-green-200 bg-green-50 text-green-700",
  "partially-linked": "border-amber-200 bg-amber-50 text-amber-700",
  inference: "border-purple-200 bg-purple-50 text-purple-700",
  unsupported: "border-red-200 bg-red-50 text-red-700",
  "evidence-missing": "border-slate-200 bg-slate-100 text-slate-600",
};

const READINESS_STYLES: Record<ReadinessState, string> = {
  INCOMPLETE: "border-red-200 bg-red-50 text-red-900",
  NOT_READY: "border-orange-200 bg-orange-50 text-orange-900",
  REVIEW_REQUIRED: "border-amber-200 bg-amber-50 text-amber-900",
  EVIDENCE_COMPLETE_FOR_HUMAN_REVIEW: "border-green-200 bg-green-50 text-green-900",
};

const CRITERION_STATUS_STYLES: Record<
  "covered" | "partially-supported" | "unsupported" | "conflicting" | "unconfirmed-suggestion",
  string
> = {
  covered: "border-green-200 bg-green-50 text-green-700",
  "partially-supported": "border-amber-200 bg-amber-50 text-amber-700",
  unsupported: "border-red-200 bg-red-50 text-red-700",
  conflicting: "border-orange-200 bg-orange-50 text-orange-700",
  "unconfirmed-suggestion": "border-slate-200 bg-slate-100 text-slate-700",
};

function buildSegmentMap(corpus: ResearchFile[]): Map<string, DocumentSegment> {
  const segments = new Map<string, DocumentSegment>();
  for (const file of corpus) {
    for (const segment of file.extraction?.segments ?? file.segments) {
      segments.set(segment.segmentId, segment);
    }
  }
  return segments;
}

function getSurroundingText(segmentText: string, quotation: string): string {
  const index = segmentText.indexOf(quotation);
  if (index < 0) return segmentText.slice(0, 800);
  const start = Math.max(0, index - 350);
  const end = Math.min(segmentText.length, index + quotation.length + 350);
  return `${start > 0 ? "..." : ""}${segmentText.slice(start, end)}${end < segmentText.length ? "..." : ""}`;
}

function PriorityBadge({ value }: { value: "High" | "Medium" | "Low" }) {
  const style =
    value === "High"
      ? "border-red-200 bg-red-50 text-red-700"
      : value === "Medium"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-blue-200 bg-blue-50 text-blue-700";
  return (
    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${style}`}>
      {value}
    </span>
  );
}

function ClaimCard({
  claim,
  onSelect,
}: {
  claim: StructuredClaim;
  onSelect: (reference: EvidenceReference) => void;
}) {
  const priority = claim.severity ?? claim.priority;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
          {CLAIM_KIND_LABELS[claim.kind]} · {claim.claimId}
        </p>
        <div className="flex flex-wrap gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${CLAIM_STATUS_STYLES[claim.status]}`}
          >
            {claim.status}
          </span>
          {priority && <PriorityBadge value={priority} />}
          {claim.hasInvalidCitations && (
            <span className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
              Invalid citation
            </span>
          )}
        </div>
      </div>
      <h3 className="mt-2 text-base font-semibold leading-7 text-slate-900">{claim.text}</h3>
      {claim.detail && <p className="mt-1 text-sm leading-6 text-slate-600">{claim.detail}</p>}
      <EvidenceList references={claim.evidence} onSelect={onSelect} />
    </div>
  );
}

function QuestionCard({
  questionId,
  questionText,
  result,
  onSelect,
}: {
  questionId: string;
  questionText: string;
  result?: QuestionResult;
  onSelect: (reference: EvidenceReference) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{questionId}</p>
          <h3 className="mt-1 text-base font-semibold leading-7 text-slate-900">{questionText}</h3>
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            result ? QUESTION_STATUS_STYLES[result.status] : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {result ? result.status : "missing result"}
        </span>
      </div>
      <p className="mt-3 text-sm leading-7 text-slate-700">
        {result?.answer || "No answer was returned for this decision question."}
      </p>
      {result?.unknownRemainder && (
        <p className="mt-2 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-800">
          Remaining unknown: {result.unknownRemainder}
        </p>
      )}
      {result && <EvidenceList references={result.evidence} onSelect={onSelect} />}
    </div>
  );
}

export default function ResultsScreen({
  analysisResult,
  corpus,
  coverageManifest,
  apiKey,
  decisionContext,
  onBack,
  onOpenSettings,
}: ResultsScreenProps) {
  const [selectedCitation, setSelectedCitation] = useState<EvidenceReference | null>(null);
  const segments = buildSegmentMap(corpus);

  if (!analysisResult) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <h2 className="text-3xl font-bold text-slate-900">No analysis results</h2>
        <p className="mt-3 text-slate-600">
          No complete decision brief was generated. Return to the decision form and try again.
        </p>
        <button
          onClick={onBack}
          className="mt-6 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Back to Decision
        </button>
      </div>
    );
  }

  const result = analysisResult;
  const readiness = result.researchReadiness;
  const readinessStyle = READINESS_STYLES[readiness.state];
  const decisionBriefStyle =
    readiness.state === "EVIDENCE_COMPLETE_FOR_HUMAN_REVIEW"
      ? "border-green-200 bg-green-50"
      : readiness.state === "REVIEW_REQUIRED"
        ? "border-amber-200 bg-amber-50"
        : "border-red-200 bg-red-50";
  const questionResultById = new Map(result.questionResults.map((item) => [item.questionId, item]));
  const answeredCount = result.questionResults.filter((item) => item.status === "answered").length;
  const partialCount = result.questionResults.filter((item) => item.status === "partially answered").length;
  const insufficientCount = result.questionResults.filter(
    (item) => item.status === "insufficient evidence" || item.status === "conflicting evidence"
  ).length;
  const selectedSegment = selectedCitation ? segments.get(selectedCitation.segmentId) : undefined;

  return (
    <div className="p-8 animate-in fade-in duration-500 max-w-4xl mx-auto">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <h2 className="text-5xl font-bold tracking-tight text-slate-900">Analysis Results</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => exportDecisionBriefPdf({ result, coverageManifest })}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition"
          >
            <Download className="h-4 w-4" />
            Download PDF
          </button>
          <button
            onClick={onBack}
            className="text-slate-500 hover:text-blue-600 font-medium transition-colors"
          >
            ← Back to Decision
          </button>
        </div>
      </div>

      <div className="mb-8 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-800">
        PDF export retains structured claims, exact source quotations, relationship labels, decision
        question statuses, citation validation, and the evidence register.
      </div>

      {coverageManifest && (
        <div
          className={`mb-8 rounded-xl border px-4 py-3 text-sm leading-6 ${
            coverageManifest.complete
              ? "border-green-200 bg-green-50 text-green-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <p className="font-semibold">
            {coverageManifest.complete ? "Complete source coverage" : "Incomplete source coverage"}
          </p>
          <p>
            {coverageManifest.totalFiles} file(s), {coverageManifest.totalSegments} source segment(s)
            {coverageManifest.totalPages > 0 ? `, ${coverageManifest.totalPages} PDF page(s)` : ""},{" "}
            {coverageManifest.chunkCount} analysis chunk(s). All accepted source units were processed
            without silent truncation.
          </p>
          {coverageManifest.units.some((unit) => unit.extractionMethod === "pdf-ocr") && (
            <p className="mt-1 text-xs text-green-800">
              {coverageManifest.units.filter((unit) => unit.extractionMethod === "pdf-ocr").length}{" "}
              segment(s) used local OCR; verify OCR-derived text against the original document.
            </p>
          )}
        </div>
      )}

      <div
        className={`mb-8 rounded-xl border px-4 py-3 text-sm leading-6 ${
          result.validationReport.invalidReferences > 0
            ? "border-red-200 bg-red-50 text-red-800"
            : "border-green-200 bg-green-50 text-green-800"
        }`}
      >
        <p className="font-semibold">
          Citation validation: {result.validationReport.validReferences} valid,{" "}
          {result.validationReport.invalidReferences} invalid of{" "}
          {result.validationReport.totalReferences} reference(s)
        </p>
        <p className="mt-1">
          Verification is deterministic: document ID, filename, segment ID, location, and exact
          quotation are checked against the extracted segment. It does not prove logical entailment.
        </p>
        {result.validationReport.invalidReasons.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-xs">
            {result.validationReport.invalidReasons.map((reason, index) => (
              <li key={index}>{reason}</li>
            ))}
          </ul>
        )}
      </div>

      <div className={`mb-8 rounded-xl border px-4 py-3 text-sm leading-6 ${readinessStyle}`}>
        <p className="font-semibold">
          Research readiness: {READINESS_LABELS[readiness.state]}
        </p>
        <p className="mt-1">{readiness.summary}</p>
        <p className="mt-1 text-xs">
          Evidence Coverage: {readiness.evidenceCoverage.coveredCriteriaCount} of{" "}
          {readiness.evidenceCoverage.explicitCriteriaCount} explicit criteria (
          {readiness.evidenceCoverage.coveragePercent}%) · {readiness.evidenceCoverage.formula}
        </p>
        <p className="mt-1 text-xs">{readiness.calibration.note}</p>
      </div>

      <div className="mb-8 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">
        <p className="font-semibold text-slate-900">Human review required</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs leading-5">
          <li>This analysis is AI-generated decision support, not a replacement for your judgment.</li>
          <li>Verify important claims against the original source passages before acting on them.</li>
          <li>Evidence coverage is not a probability that the recommendation is correct.</li>
          <li>
            InsightLens does not replace qualified professional advice for consequential legal,
            medical, financial, or other regulated decisions.
          </li>
        </ul>
      </div>

      <div className="space-y-8">
        <div className={`rounded-2xl border p-6 ${decisionBriefStyle}`}>
          <CardTitle icon={<FileText className="h-5 w-5" />} title="Decision Brief" />
          <div className="rounded-xl bg-white/70 border border-white p-5">
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Final Decision
            </p>
            <h3 className="mt-2 text-3xl font-bold text-slate-900">
              {result.decisionBrief.finalDecision}
            </h3>
            {result.decisionBrief.rationale && (
              <p className="mt-4 text-lg leading-8 text-slate-700">
                {result.decisionBrief.rationale}
              </p>
            )}
          </div>

          <div className="mt-4 rounded-xl bg-white/70 border border-white p-5">
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Next Best Action
            </p>
            <p className="mt-2 leading-7 text-slate-700">
              {result.decisionBrief.nextBestAction ||
                "Review the validated evidence and question coverage before proceeding."}
            </p>
          </div>

          {(result.decisionBrief.evidenceSummary || result.decisionBrief.riskSummary) && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {result.decisionBrief.evidenceSummary && (
                <div className="rounded-xl bg-white/70 border border-white p-5">
                  <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Evidence Summary
                  </p>
                  <p className="mt-2 leading-7 text-slate-700">
                    {result.decisionBrief.evidenceSummary}
                  </p>
                </div>
              )}
              {result.decisionBrief.riskSummary && (
                <div className="rounded-xl bg-white/70 border border-white p-5">
                  <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Remaining Risk
                  </p>
                  <p className="mt-2 leading-7 text-slate-700">
                    {result.decisionBrief.riskSummary}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="mt-4">
            <ClaimCard claim={result.recommendationClaim} onSelect={setSelectedCitation} />
          </div>
        </div>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <CardTitle icon={<ListChecks className="h-5 w-5" />} title="Decision Question Coverage" />
          <p className="mb-4 text-sm leading-6 text-slate-600">
            {result.decisionQuestions.length} stable question ID(s) were defined before analysis:{" "}
            {answeredCount} answered, {partialCount} partially answered, {insufficientCount}{" "}
            insufficient or conflicting. Click any citation to inspect the exact passage in the
            original extracted segment.
          </p>
          <div className="space-y-4">
            {result.decisionQuestions.map((question) => (
              <QuestionCard
                key={question.id}
                questionId={question.id}
                questionText={question.text}
                result={questionResultById.get(question.id)}
                onSelect={setSelectedCitation}
              />
            ))}
          </div>
        </section>

        {result.executiveSummary && (
          <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-6 shadow-sm">
            <CardTitle icon={<Sparkles className="h-5 w-5" />} title="Analysis Summary" />
            <p className="text-lg leading-8 text-slate-700">{result.executiveSummary}</p>
          </div>
        )}

        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <CardTitle icon={<Gauge className="h-5 w-5" />} title="Research Readiness" />
          <div className={`rounded-xl border p-4 ${readinessStyle}`}>
            <p className="text-sm font-semibold uppercase tracking-wide">
              {READINESS_LABELS[readiness.state]}
            </p>
            <p className="mt-2 text-base leading-7 text-slate-700">{readiness.summary}</p>
            <p className="mt-2 text-xs leading-6">
              {readiness.canProceedToHumanReview
                ? "Ready for human review only; this is not an automated decision recommendation."
                : "Do not rely on this result as decision-ready until the blockers below are resolved."}
            </p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm text-slate-500">Evidence Coverage</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {readiness.evidenceCoverage.coveredCriteriaCount} /{" "}
                {readiness.evidenceCoverage.explicitCriteriaCount} (
                {readiness.evidenceCoverage.coveragePercent}%)
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {readiness.evidenceCoverage.formula}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm text-slate-500">Valid Citations</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {result.validationReport.validReferences}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm text-slate-500">Invalid Citations</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {result.validationReport.invalidReferences}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm text-slate-500">Question Results</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {result.questionResults.length} / {result.decisionQuestions.length}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {readiness.evidenceCoverage.coveredRule}
          </p>
          <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-6 text-slate-600">
            {readiness.calibration.note}
          </p>

          {readiness.evidenceCoverage.criteria.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Criterion Coverage
              </h3>
              <div className="mt-3 space-y-3">
                {readiness.evidenceCoverage.criteria.map((item) => (
                  <div
                    key={item.questionId}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {item.questionId}
                          {item.isSuggestion ? " · Suggested criterion" : ""}
                        </p>
                        <p className="mt-1 text-sm font-semibold leading-6 text-slate-900">
                          {item.criterion}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${CRITERION_STATUS_STYLES[item.status]}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <EvidenceList
                      references={item.supportingEvidence}
                      onSelect={setSelectedCitation}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Readiness Blockers ({readiness.blockers.length})
            </h3>
            {readiness.blockers.length === 0 ? (
              <p className="mt-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
                No readiness blockers detected.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {readiness.blockers.map((blocker) => (
                  <div
                    key={blocker.id}
                    className="rounded-xl border border-amber-200 bg-amber-50/60 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        {BLOCKER_CATEGORY_LABELS[blocker.category]}
                      </span>
                      {blocker.questionId && (
                        <span className="text-xs font-semibold text-slate-600">
                          {blocker.questionId}
                        </span>
                      )}
                      {blocker.filename && (
                        <span className="text-xs text-slate-600">
                          {blocker.filename}
                          {blocker.locationLabel ? ` · ${blocker.locationLabel}` : ""}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-900">{blocker.message}</p>
                    <p className="mt-1 text-xs leading-6 text-slate-600">
                      Resolve: {blocker.resolution}
                    </p>
                    <EvidenceList references={blocker.evidence} onSelect={setSelectedCitation} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <CardTitle icon={<GitBranch className="h-5 w-5" />} title="What Could Change This Decision?" />
          {result.decisionChangers.length > 0 ? (
            <div className="space-y-4">
              {result.decisionChangers.map((item, index) => (
                <div key={index} className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="text-lg font-semibold text-slate-900">
                      {item.missingInformation}
                    </h3>
                    <PriorityBadge value={item.priority} />
                  </div>
                  {item.whyItCouldChangeDecision && (
                    <p className="mt-3 text-sm leading-7 text-slate-700">
                      {item.whyItCouldChangeDecision}
                    </p>
                  )}
                  {item.recommendedAction && (
                    <div className="mt-4 rounded-xl border border-blue-100 bg-white p-4">
                      <p className="text-sm font-semibold text-blue-900">Recommended action</p>
                      <p className="mt-1 leading-7 text-blue-800">{item.recommendedAction}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-green-200 bg-green-50 p-5 text-green-800">
              No decision-changing gaps were detected from the uploaded research.
            </div>
          )}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <CardTitle
            icon={<TriangleAlert className="h-5 w-5" />}
            title="Conclusions, Key Findings, Risks, Contradictions & Alternatives"
          />
          <div className="space-y-6">
            {(
              [
                ["Conclusions", result.conclusions],
                ["Key Findings", result.factualFindings],
                ["Risks", result.risks],
                ["Contradictions", result.contradictions],
                ["Alternatives", result.alternatives],
              ] as [string, StructuredClaim[]][]
            ).map(([label, claims]) => (
              <div key={label}>
                <h3 className="mb-3 text-lg font-semibold text-slate-900">{label}</h3>
                {claims.length > 0 ? (
                  <div className="space-y-3">
                    {claims.map((claim) => (
                      <ClaimCard key={claim.claimId} claim={claim} onSelect={setSelectedCitation} />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm italic text-slate-500">
                    No {label.toLowerCase()} were identified from the uploaded research.
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {result.recommendedNextSteps.length > 0 && (
          <section className="bg-blue-50 border border-blue-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <CardTitle icon={<ListChecks className="h-5 w-5" />} title="Recommended Next Steps" />
            </div>
            <ul className="space-y-3">
              {result.recommendedNextSteps.map((step, index) => (
                <li
                  key={index}
                  className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-white/80 p-4"
                >
                  <Layers3 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div>
                    <p className="font-medium text-slate-900">{step.action}</p>
                    {step.reason && <p className="mt-1 text-sm text-slate-600">{step.reason}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <FollowUpPanel
          apiKey={apiKey}
          decisionContext={decisionContext}
          analysisResult={result}
          corpus={corpus}
          onOpenSettings={onOpenSettings}
          onSelectCitation={setSelectedCitation}
        />

        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <CardTitle icon={<Database className="h-5 w-5" />} title="Evidence Register" />
          {result.evidenceRegister.length > 0 ? (
            <div className="space-y-3">
              {result.evidenceRegister.map((reference, index) => (
                <button
                  key={`${reference.segmentId}-${index}`}
                  type="button"
                  onClick={() => setSelectedCitation(reference)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-blue-200 hover:bg-blue-50"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700">
                    <BadgeCheck className="h-4 w-4" />
                    {reference.filename} · {reference.locationLabel} ·{" "}
                    {RELATIONSHIP_LABELS[reference.relationship]}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-700">
                    &quot;{reference.quotation}&quot;
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm italic text-slate-500">
              No validated exact source quotations were retained.
            </p>
          )}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <CardTitle icon={<Brain className="h-5 w-5" />} title="Themes, Assumptions & Missing Evidence" />
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Major Themes
              </h3>
              {result.majorThemes.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {result.majorThemes.map((theme, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center rounded-2xl bg-blue-50 text-blue-700 border border-blue-100 px-3 py-1.5 text-sm font-medium"
                    >
                      {theme}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm italic text-slate-500">No major themes identified.</p>
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Assumptions Used
              </h3>
              {result.assumptionsUsed.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {result.assumptionsUsed.map((item, index) => (
                    <li key={index} className="text-sm leading-6 text-slate-700">
                      {item.assumption}
                      {item.impact && <span className="text-slate-500"> — {item.impact}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm italic text-slate-500">No explicit assumptions recorded.</p>
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Missing Evidence
              </h3>
              {result.evidenceMissing.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {result.evidenceMissing.map((item, index) => (
                    <li
                      key={index}
                      className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm leading-6 text-amber-900"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm italic text-slate-500">
                  No significant research gaps detected.
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      {selectedCitation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          onClick={(event) => event.target === event.currentTarget && setSelectedCitation(null)}
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                  Source Citation
                </p>
                <h3 className="mt-1 text-xl font-bold text-slate-900">
                  {selectedCitation.filename} · {selectedCitation.locationLabel}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedCitation.documentId} / {selectedCitation.segmentId}
                </p>
              </div>
              <button
                onClick={() => setSelectedCitation(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close citation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-6 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  {RELATIONSHIP_LABELS[selectedCitation.relationship]}
                </span>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    selectedCitation.validation === "valid"
                      ? "border-green-200 bg-green-50 text-green-700"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {selectedCitation.validation === "valid" ? "Deterministically validated" : "Invalid citation"}
                </span>
              </div>

              {selectedCitation.invalidReason && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">
                  {selectedCitation.invalidReason}
                </div>
              )}

              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Exact Quotation
                </p>
                <blockquote className="mt-2 rounded-xl border border-blue-100 bg-blue-50 p-4 text-base leading-7 text-slate-800">
                  &quot;{selectedCitation.quotation}&quot;
                </blockquote>
              </div>

              {selectedSegment ? (
                <>
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                      Surrounding Extracted Text
                    </p>
                    <p className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-7 text-slate-700">
                      {getSurroundingText(selectedSegment.text, selectedCitation.quotation)}
                    </p>
                  </div>
                  <details className="rounded-xl border border-slate-200 bg-white p-4">
                    <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                      Inspect original extracted segment ({selectedSegment.extractionMethod})
                    </summary>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                      {selectedSegment.text}
                    </p>
                    {selectedSegment.quality.note && (
                      <p className="mt-3 text-xs text-amber-700">
                        {selectedSegment.quality.note}
                      </p>
                    )}
                  </details>
                </>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  The original extracted segment for this citation is not available in the current
                  corpus.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
