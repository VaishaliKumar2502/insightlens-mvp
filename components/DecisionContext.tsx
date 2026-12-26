"use client";

import React, { useMemo, useRef, useEffect } from "react";
import type { AnalysisProgress } from "../lib/analysisPipeline";
import type { CoverageManifest } from "../lib/documentSegments";

export interface DecisionContextData {
  description: string;
  goal: string;
  constraints: string;
  preferences: string;
  criteria: string;
}

interface DecisionContextProps {
  onAnalyze: (data: DecisionContextData) => void | Promise<void>;
  formData: DecisionContextData;
  onFormDataChange: (data: DecisionContextData) => void;
  loading?: boolean;
  uiMessage?: {
    type: "error" | "warning" | "info";
    title: string;
    description: string;
  } | null;
  analysisStatus?: string;
  analysisProgress?: AnalysisProgress | null;
  coverageManifest?: CoverageManifest | null;
  hasApiKey?: boolean;
  hasUsableResearch?: boolean;
  onOpenSettings?: () => void;
  onClearMessage?: () => void;
}

const PHASES = [
  "Enumerate every source segment",
  "Analyze bounded chunks sequentially",
  "Aggregate the complete decision brief",
];

export default function DecisionContext({
  onAnalyze,
  formData,
  onFormDataChange,
  loading,
  uiMessage,
  analysisStatus,
  analysisProgress,
  coverageManifest,
  hasApiKey = false,
  hasUsableResearch = false,
  onOpenSettings,
  onClearMessage,
}: DecisionContextProps) {
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const isFormValid = useMemo(() => {
    return formData.description.trim().length >= 15;
  }, [formData.description]);

  const currentPhaseIndex =
    analysisProgress?.phase === "complete"
      ? PHASES.length
      : analysisProgress?.phase === "aggregating"
      ? 2
      : analysisProgress?.phase === "chunks"
      ? 1
      : analysisProgress?.phase === "segments"
      ? 0
      : -1;

  const showIncompleteState =
    !loading &&
    coverageManifest !== null &&
    coverageManifest !== undefined &&
    !coverageManifest.complete;

  const failedUnits = coverageManifest?.units.filter(
    (unit) =>
      unit.state === "extraction-failed" ||
      unit.state === "ocr-failed" ||
      unit.state === "analysis-failed"
  ) ?? [];

  const buttonText = loading
    ? "Analyzing Research..."
    : !hasApiKey
      ? "Configure API Key"
      : !hasUsableResearch
        ? "Select Research First"
        : !isFormValid
          ? "Describe Your Decision"
          : uiMessage?.type === "error"
            ? "Try Again"
            : "Analyze Research";

  const buttonDisabled = loading || !hasUsableResearch || !isFormValid;

  const buttonClassName =
    !hasApiKey
      ? "bg-amber-600 hover:bg-amber-700 text-white"
      : !buttonDisabled
        ? "bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-200"
        : "bg-slate-200 text-slate-400 cursor-not-allowed";

  const updateField = (field: keyof typeof formData, value: string) => {
    if (uiMessage && !loading) onClearMessage?.();
    onFormDataChange({ ...formData, [field]: value });
  };

  useEffect(() => {
    const scrollContainer = document.querySelector(
      "[data-workspace-scroll]"
    ) as HTMLElement | null;

    scrollContainer?.scrollTo({
      top: 0,
      behavior: "instant" as ScrollBehavior,
    });

    const timer = setTimeout(() => {
      descriptionRef.current?.focus();
    }, 50);

    return () => clearTimeout(timer);
  }, []);

  const fields = [
    {
      id: "description",
      label: "What decision are you trying to make? *",
      required: true,
      placeholder:
        "Please describe an actual decision (at least 15 characters). \nExample: Should our company expand into the UAE market or strengthen our presence in India first?.",
    },
    {
      id: "goal",
      label: "Goal",
      required: false,
      placeholder:
        "Example: Maximize long-term revenue while minimizing operational risk.",
    },
    {
      id: "constraints",
      label: "Constraints",
      required: false,
      placeholder:
        "Example: Budget under $100k, launch within 6 months, team of 5 engineers.",
    },
    {
      id: "preferences",
      label: "Preferences",
      required: false,
      placeholder:
        "Example: Prioritize evidence-backed recommendations and clearly explain trade-offs.",
    },
    {
      id: "criteria",
      label: "Decision Criteria",
      required: false,
      placeholder:
        "Example: Cost, ROI, implementation effort, scalability, and customer impact.",
    },
  ] as const;

  return (
    <div className="max-w-3xl mx-auto w-full p-8 animate-in fade-in duration-500">
      <div className="mb-10 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">
          Tell us about your decision
        </h1>

        <p className="mt-3 max-w-2xl mx-auto text-lg leading-8 text-slate-500">
          Start by describing the decision you&apos;re trying to make. Add goals or constraints only if they matter. They help generate more focused recommendations. We&apos;ll use your complete uploaded research to analyze this decision.
        </p>
      </div>

      <div className="space-y-6">
        {fields.map((field) => (
          <div key={field.id}>
            <label className="block text-[20px] font-semibold text-slate-900 mb-3 tracking-[-0.01em]">
              {field.label}
              {!field.required && (
                <span className="ml-2 text-xs font-normal text-slate-400">
                  (Optional)
                </span>
              )}
            </label>
            <textarea
              disabled={loading}
              ref={field.id === "description" ? descriptionRef : undefined}
              rows={4}
              className="w-full p-4 border border-slate-200 rounded-xl bg-white resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none placeholder:text-slate-400"
              placeholder={field.placeholder}
              value={formData[field.id]}
              onChange={(e) => updateField(field.id, e.target.value)}
            />
          </div>
        ))}
      </div>

      {uiMessage && (
        <div
          className={`mt-8 rounded-2xl border p-6 transition-all ${
            uiMessage.type === "error"
              ? "border-red-200 bg-red-50"
              : uiMessage.type === "warning"
                ? "border-amber-200 bg-amber-50"
                : "border-blue-200 bg-blue-50"
          }`}
        >
          <div className="flex items-start gap-4">
            <div className="mt-1 text-2xl">
              {uiMessage.type === "error" ? "⚠️" : "ℹ️"}
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-slate-900">
                {uiMessage.title}
              </h3>
              <p className="mt-2 leading-7 text-slate-600">
                {uiMessage.description}
              </p>
              {uiMessage.type === "error" && (
                <p className="mt-4 text-sm text-slate-500">
                  No recommendation was generated. Your documents and decision details remain in the
                  current application state; content already sent to Gemini is governed by Google&apos;s
                  applicable terms. Fix the issue above and run a fresh analysis.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {showIncompleteState && coverageManifest && (
        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h3 className="text-lg font-semibold text-amber-900">
            Incomplete source coverage
          </h3>
          <p className="mt-2 text-sm leading-6 text-amber-800">
            {coverageManifest.incompleteReason ??
              "Not every accepted source unit finished processing. No recommendation is shown."}
          </p>
          <p className="mt-2 text-sm text-amber-800">
            Processed {coverageManifest.processedChunkIds.length} of {coverageManifest.chunkCount} analysis chunk(s) across {coverageManifest.totalFiles} file(s) and {coverageManifest.totalSegments} source segment(s).
          </p>
          {failedUnits.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-amber-900">
              {failedUnits.map((unit) => (
                <li key={unit.segmentId}>
                  <span className="font-semibold">{unit.filename}</span> ({unit.locationLabel}, {unit.state}): {unit.error ?? "unprocessed"}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-10 pb-10">
        {loading && (
          <div className="mb-8 rounded-2xl border border-blue-200 bg-blue-50 p-6">
            <div className="flex items-start gap-4">
              <div className="mt-1">
                <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-blue-600 border-t-transparent" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-slate-900">
                  Analyzing the complete corpus
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Every accepted source unit is enumerated, split into bounded chunks without truncation, and analyzed sequentially.
                </p>

                {analysisProgress && (
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-blue-100 bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Files</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {analysisProgress.filesProcessed} / {analysisProgress.filesTotal}
                      </p>
                    </div>
                    <div className="rounded-xl border border-blue-100 bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Pages / Segments</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {analysisProgress.pagesTotal > 0
                          ? `${analysisProgress.pagesTotal} page(s) · `
                          : ""}
                        {analysisProgress.segmentsProcessed} / {analysisProgress.segmentsTotal} segment(s)
                      </p>
                    </div>
                    <div className="rounded-xl border border-blue-100 bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Chunks</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {analysisProgress.chunksProcessed} / {analysisProgress.chunksTotal}
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-6 space-y-3">
                  {PHASES.map((phase, index) => {
                    const completed = index < currentPhaseIndex;
                    const current = index === currentPhaseIndex;
                    return (
                      <div key={phase} className="flex items-center gap-3">
                        {completed ? (
                          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-green-600 text-white text-sm font-bold">
                            ✓
                          </div>
                        ) : current ? (
                          <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-blue-600 border-t-transparent" />
                        ) : (
                          <div className="h-6 w-6 rounded-full border-2 border-slate-300" />
                        )}
                        <span
                          className={`text-sm ${
                            completed
                              ? "text-green-700 font-medium"
                              : current
                                ? "text-blue-700 font-semibold"
                                : "text-slate-400"
                          }`}
                        >
                          {phase}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-6 rounded-xl bg-white border border-blue-100 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                    Current Activity
                  </p>
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    {analysisStatus || "Preparing analysis..."}
                  </p>
                </div>

                {analysisProgress && analysisProgress.chunksProcessed === analysisProgress.chunksTotal && analysisProgress.chunksTotal > 0 && (
                  <p className="mt-4 text-sm font-semibold text-green-700">
                    All accepted source units finished processing.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <button
          onClick={() => {
            if (!hasApiKey) {
              onOpenSettings?.();
              return;
            }
            if (buttonDisabled) return;
            onAnalyze(formData);
          }}
          disabled={buttonDisabled}
          className={`w-full py-4 rounded-xl font-bold text-lg transition-all disabled:cursor-not-allowed disabled:opacity-90 ${buttonClassName}`}
        >
          {buttonText}
        </button>
        <p className="mt-3 text-center text-xs leading-5 text-slate-500">
          Running analysis sends extracted document text and your decision context directly from
          your browser to Google Gemini using your configured API key. You will confirm this before
          the first analysis in this browser session.
        </p>
      </div>
    </div>
  );
}
