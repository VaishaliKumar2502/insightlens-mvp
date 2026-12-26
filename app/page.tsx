"use client";

import React, { useState, useRef, useEffect } from 'react';
import { Mail, X, Sparkles, ShieldCheck, FileText } from "lucide-react";
import PrivacyDisclosureModal from "../components/PrivacyDisclosureModal";
import SettingsModal from "../components/SettingsModal";
import {
  UploadPanelHandle,
  ResearchFile,
} from "../components/UploadPanel";
import { Sidebar } from "../components/Sidebar";
import Workspace from "../components/Workspace";
import type { DecisionContextData } from "../components/DecisionContext";
import {
  AnalysisProgress,
  AnalysisResult,
  PipelineError,
  runAnalysisPipeline,
} from "../lib/analysisPipeline";
import type { CoverageManifest, DocumentExtraction } from "../lib/documentSegments";

const BookOpenIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
  </svg>
);

const SearchCheckIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
  </svg>
);

const TargetIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zm-7.518-.267A8.25 8.25 0 1120.25 10.5M8.288 14.212A5.25 5.25 0 1117.25 10.5" />
  </svg>
);

const CollapseIcon = ({ className, direction = 'left' }: { className?: string; direction?: 'left' | 'right' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    {direction === 'left' ? (
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
    ) : (
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    )}
  </svg>
);

const Header = () => {
  return (
    <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 shrink-0 relative z-20">
      <div className="flex items-center">
        <h1 className="text-[22px] font-bold text-gray-900 tracking-tight">
          InsightLens
        </h1>
      </div>

      <div className="flex items-center">
        <div
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 bg-gray-100 text-xs font-semibold text-gray-600"
        >
          IL
        </div>
      </div>
    </header>
  );
};

export const RightPanel = ({ onCollapse }: { onCollapse: () => void }) => {
  return (
    <aside className="w-[320px] bg-[#fafafa] border-l border-gray-200 flex flex-col shrink-0 relative z-10">
      <button
        onClick={onCollapse}
        className="absolute -left-3 top-4 bg-white border border-gray-200 rounded p-0.5 text-gray-400 hover:text-gray-600 shadow-sm z-10"
        aria-label="Collapse right panel"
      >
        <CollapseIcon className="w-4 h-4" direction="right" />
      </button>

      <div className="p-6 flex flex-col h-full overflow-y-auto">
        <h2 className="text-[18px] font-semibold text-gray-900 mb-6 text-center">How It Helps</h2>

        <div className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3 text-slate-900">
              <BookOpenIcon className="w-5 h-5 text-[#2563eb]" />
              <h3 className="font-bold text-[15px]">Understand Research</h3>
            </div>
            <p className="text-[14px] text-slate-600 leading-relaxed mb-4">
              Turn hundreds of pages into key findings, major themes and executive summaries.
            </p>
            <div className="border-t border-gray-100 pt-3">
              <p className="text-[11px] font-bold tracking-[0.08em] text-slate-400 uppercase">
                EXECUTIVE SUMMARIES • THEMES • CITATIONS
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3 text-slate-900">
              <SearchCheckIcon className="w-5 h-5 text-[#2563eb]" />
              <h3 className="font-bold text-[15px]">Find What&apos;s Missing</h3>
            </div>
            <p className="text-[14px] text-slate-600 leading-relaxed mb-4">
              Discover blind spots, research gaps and unanswered questions before making decisions.
            </p>
            <div className="border-t border-gray-100 pt-3">
              <p className="text-[11px] font-bold tracking-[0.08em] text-slate-400 uppercase">
                BLIND SPOTS • GAPS • CONTRADICTIONS
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3 text-slate-900">
              <TargetIcon className="w-5 h-5 text-[#2563eb]" />
              <h3 className="font-bold text-[15px]">Make Better Decisions</h3>
            </div>
            <p className="text-[14px] text-slate-600 leading-relaxed mb-4">
              Compare alternatives, evaluate trade-offs and generate evidence-backed recommendations.
            </p>
            <div className="border-t border-gray-100 pt-3">
              <p className="text-[11px] font-bold tracking-[0.08em] text-slate-400 uppercase leading-relaxed">
                ALTERNATIVES • RISKS • RECOMMENDATIONS
              </p>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};

const ContactSupportModal = ({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-7 shadow-2xl">
        <div className="mb-7 flex items-center justify-between">
          <h2 className="text-center text-xl font-bold tracking-wide text-slate-900">
            CONTACT CORPORATE SUPPORT
          </h2>

          <button
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close support modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <a
            href="mailto:vaishali.gupta2502@gmail.com"
            className="flex items-center gap-5 rounded-xl border border-slate-200 p-5 transition hover:border-blue-200 hover:bg-blue-50"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Mail className="h-5 w-5" />
            </div>

            <div>
              <p className="font-semibold text-slate-900">
                Email Helpdesk
              </p>
              <p className="text-sm font-medium text-slate-500">
                vaishali.gupta2502@gmail.com
              </p>
            </div>
          </a>
        </div>
      </div>
    </div>
  );
};

const AboutModal = ({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="shrink-0 border-b border-slate-100 p-7 pb-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Sparkles className="h-6 w-6" />
              </div>

              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                InsightLens
              </h2>

              <p className="mt-1 text-sm font-medium text-slate-500">
                Evidence-backed research decision copilot · MVP v1.0
              </p>
            </div>

            <button
              onClick={onClose}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close about modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto p-7 pt-5">
          <p className="text-base leading-7 text-slate-700">
            InsightLens is an AI research decision copilot that analyzes uploaded documents, extracts evidence, identifies gaps, risks, alternatives, contradictions, and generates an evidence-backed decision brief with recommendations, next steps and what could realistically change the recommendation.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-2 flex items-center gap-2 text-slate-900">
                <FileText className="h-4 w-4 text-blue-600" />
                <p className="font-semibold">
                  Understand Research
                </p>
              </div>

              <p className="text-sm leading-6 text-slate-600">
                Generates analysis summaries, key findings, major themes, supporting evidence, and source-aware extracted facts.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-2 flex items-center gap-2 text-slate-900">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                <p className="font-semibold">
                  Find What Is Missing
                </p>
              </div>

              <p className="text-sm leading-6 text-slate-600">
                Identifies missing evidence, research readiness, contradictions, and the specific gaps that could change the decision.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-2 flex items-center gap-2 text-slate-900">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <p className="font-semibold">
                  Make Better Decisions
                </p>
              </div>

              <p className="text-sm leading-6 text-slate-600">
                Produces a decision brief with final decision, rationale, criterion-based evidence coverage, readiness blockers, evidence summary, remaining risk, alternatives, trade-offs, and next best action.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-2 flex items-center gap-2 text-slate-900">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                <p className="font-semibold">
                  MVP Architecture
                </p>
              </div>

              <p className="text-sm leading-6 text-slate-600">
                Runs without a custom backend. Analysis uses your Gemini API key and sequentially reviews bounded chunks covering the complete accepted corpus, with a source-coverage manifest. Corpora beyond supported limits are rejected before analysis.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <p className="text-sm font-semibold text-blue-900">
              Current capabilities
            </p>

            <p className="mt-1 text-sm leading-6 text-blue-800">
              Upload files, select research sources, enter decision context, analyze selected documents, review a decision brief, inspect key findings, compare major themes, evaluate supporting evidence, check research readiness, identify decision-changing gaps, review risks, detect contradictions, compare alternatives, follow recommended next steps, and ask bounded evidence-grounded follow-up questions over retrieved passages.
            </p>
          </div>

          <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <p className="text-sm font-semibold text-blue-900">
              Privacy, cost, and human review
            </p>

            <p className="mt-1 text-sm leading-6 text-blue-800">
              Document text is extracted in your browser and, when you run analysis or ask a
              follow-up, extracted source content, decision context, and the question are sent
              directly to Google Gemini using your API key. Follow-ups send only locally retrieved
              source passages and their stable evidence IDs. InsightLens does not use its own
              application server to receive those requests. Google&apos;s applicable terms and your
              account or service tier determine how submitted content is handled. Do not upload
              sensitive, personal, or confidential documents unless your Google terms permit it;
              use synthetic or properly redacted documents for the public demo. InsightLens cannot
              reliably determine whether your Google project has billing enabled, so API usage is
              subject to your Google account and quota; each follow-up consumes additional quota.
              If quota is exhausted, requests stop without automatic retries or provider/model
              switching. Uploaded documents and decision content from this session are not saved to
              browser storage, but content sent to Gemini is governed by Google&apos;s terms.
            </p>
          </div>

          <div className="mt-6 rounded-xl border border-amber-100 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-900">
              Important note
            </p>

            <p className="mt-1 text-sm leading-6 text-amber-800">
              InsightLens provides AI-generated decision support and does not replace qualified
              professional advice for legal, financial, medical, or other regulated decisions.
              Evidence coverage is not a probability that the recommendation is correct. Verify
              important claims against the original source passages. Uploaded documents are treated
              as untrusted source data; output schema and exact citation checks are enforced
              deterministically, though prompt-injection risk cannot be eliminated. Scanned PDF pages
              use local browser OCR and may need verification against the original.
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span>
              InsightLens MVP
            </span>

            <span>
              Browser-side extraction · Direct Gemini API analysis
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const uploadPanelRef = useRef<UploadPanelHandle | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);

  const [corpus, setCorpus] = useState<ResearchFile[]>([]);
  const [decisionContext, setDecisionContext] = useState<DecisionContextData>({
    description: "",
    goal: "",
    constraints: "",
    preferences: "",
    criteria: "",
  });
  const [workflow, setWorkflow] = useState<"upload" | "decision" | "results">("upload");
  const [apiKey, setApiKey] = useState("");
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [privacyDialogOpen, setPrivacyDialogOpen] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<DecisionContextData | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [coverageManifest, setCoverageManifest] = useState<CoverageManifest | null>(null);
  const [loading, setLoading] = useState(false);
  const selectedFile = corpus.find(f => f.id === selectedFileId) ?? null;
  const [analysisStatus, setAnalysisStatus] = useState("");
  const [uiMessage, setUiMessage] = useState<{
    type: "error" | "warning" | "info";
    title: string;
    description: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const savedKey = localStorage.getItem("geminiApiKey");
      if (savedKey) setApiKey(savedKey);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const hasUsableResearch = corpus.some(
    (file) =>
      file.selected &&
      file.status === "completed" &&
      file.extraction?.completed === true &&
      file.segments.some((segment) => segment.state === "extracted")
  );

  const toggleFileSelection = (id: string) => {
    setCorpus((prev) => {
      const nextCorpus = prev.map((file) =>
        file.id === id ? { ...file, selected: !file.selected } : file
      );

      const hasSelectedCompletedFile = nextCorpus.some(
        (file) =>
          file.selected &&
          file.status === "completed" &&
          file.extraction?.completed === true &&
          file.segments.some((segment) => segment.state === "extracted")
      );

      if (hasSelectedCompletedFile) {
        setUiMessage((message) =>
          message?.title === "No usable research found" ? null : message
        );
      }

      return nextCorpus;
    });
  };

  const getSelectedExtractions = (): DocumentExtraction[] =>
    corpus
      .filter(
        (file) =>
          file.selected &&
          file.status === "completed" &&
          file.extraction?.completed === true &&
          file.segments.some((segment) => segment.state === "extracted")
      )
      .map((file) => file.extraction as DocumentExtraction);

  const startAnalysis = async (
    decision: DecisionContextData,
    selectedExtractions: DocumentExtraction[]
  ) => {
    setUiMessage(null);
    setAnalysisResult(null);
    setAnalysisProgress(null);
    setCoverageManifest(null);
    setWorkflow("decision");
    setLoading(true);
    setAnalysisStatus("Enumerating accepted source segments...");

    try {
      const { result, manifest } = await runAnalysisPipeline({
        extractions: selectedExtractions,
        decision,
        apiKey,
        onProgress: (progress) => {
          setAnalysisProgress(progress);
          setCoverageManifest(progress.manifest);
          setAnalysisStatus(progress.message);
        },
      });

      setAnalysisResult(result);
      setCoverageManifest(manifest);
      setWorkflow("results");
    } catch (error) {
      if (error instanceof PipelineError) {
        if (error.manifest) setCoverageManifest(error.manifest);
        setUiMessage({
          type: error.kind === "invalid-decision" ? "warning" : "error",
          title: error.title,
          description: error.description,
        });
      } else {
        setUiMessage({
          type: "error",
          title: "Incomplete analysis",
          description:
            "An unexpected error stopped analysis before a complete decision brief was generated. No recommendation was generated.",
        });
      }
    } finally {
      setLoading(false);
      setAnalysisStatus("");
    }
  };

  const handleAnalyze = async (decision: DecisionContextData) => {
    const selectedExtractions = getSelectedExtractions();

    if (selectedExtractions.length === 0) {
      setUiMessage({
        type: "warning",
        title: "No usable research found",
        description:
          "Select at least one successfully processed document before generating recommendations.",
      });
      return;
    }

    if (!apiKey) {
      setUiMessage({
        type: "warning",
        title: "Configure your API key",
        description: "Add your own Gemini API key before analyzing research.",
      });
      setSettingsOpen(true);
      return;
    }

    if (!privacyAcknowledged) {
      setPendingDecision(decision);
      setPrivacyDialogOpen(true);
      return;
    }

    await startAnalysis(decision, selectedExtractions);
  };

  const handlePrivacyAcknowledge = () => {
    const decision = pendingDecision;
    setPrivacyDialogOpen(false);
    setPendingDecision(null);
    setPrivacyAcknowledged(true);

    if (!decision) return;

    const selectedExtractions = getSelectedExtractions();
    if (selectedExtractions.length === 0) {
      setUiMessage({
        type: "warning",
        title: "No usable research found",
        description:
          "Select at least one successfully processed document before generating recommendations.",
      });
      return;
    }

    if (!apiKey) {
      setUiMessage({
        type: "warning",
        title: "Configure your API key",
        description: "Add your own Gemini API key before analyzing research.",
      });
      setSettingsOpen(true);
      return;
    }

    void startAnalysis(decision, selectedExtractions);
  };

  const handlePrivacyCancel = () => {
    setPrivacyDialogOpen(false);
    setPendingDecision(null);
  };

  const handleApiKeyValidated = (validatedKey: string) => {
    setApiKey(validatedKey);
    setUiMessage(null);
    setSettingsOpen(false);
  };

  const handleApiKeyCleared = () => {
    setApiKey("");
    setPrivacyAcknowledged(false);
    setUiMessage({
      type: "info",
      title: "Saved API key removed",
      description:
        "The Gemini API key was removed from this browser's localStorage. Add a key in Settings to run analysis.",
    });
  };

  const returnToUpload = () => {
    setSelectedFileId(null);
    setAnalysisResult(null);
    setAnalysisProgress(null);
    setCoverageManifest(null);
    setUiMessage(null);
    setAnalysisStatus("");
    setWorkflow("upload");
  };

  const handleUploadClick = () => {
    if (workflow === "upload") {
      uploadPanelRef.current?.triggerUpload();
      return;
    }

    returnToUpload();
  };

  return (
    <div className="flex flex-col h-screen w-full bg-white overflow-hidden text-slate-900 font-sans">
      <Header />

      <div className="flex flex-1 overflow-hidden relative">
        {leftPanelOpen ? (
          <Sidebar
            corpus={corpus}
            selectedFileId={selectedFileId}
            onFileSelect={setSelectedFileId}
            onToggleSelect={toggleFileSelection}
            onUploadClick={handleUploadClick}
            onConfigureApi={() => setSettingsOpen(true)}
            onContactSupport={() => setSupportOpen(true)}
            onAbout={() => setAboutOpen(true)}
            onCollapse={() => setLeftPanelOpen(false)}
          />
        ) : (
          <button
            onClick={() => setLeftPanelOpen(true)}
            className="absolute left-3 top-4 z-30 rounded border border-gray-200 bg-white p-1 text-gray-500 shadow-sm hover:text-gray-900"
            aria-label="Expand left panel"
          >
            <CollapseIcon className="h-4 w-4" direction="right" />
          </button>
        )}

        <Workspace
          uploadPanelRef={uploadPanelRef}
          workflow={workflow}
          corpus={corpus}
          setCorpus={setCorpus}
          analysisResult={analysisResult}
          analysisProgress={analysisProgress}
          coverageManifest={coverageManifest}
          selectedFile={workflow === "upload" ? null : selectedFile}
          onAnalyze={handleAnalyze}
          formData={decisionContext}
          onFormDataChange={setDecisionContext}
          loading={loading}
          uiMessage={uiMessage}
          hasApiKey={Boolean(apiKey)}
          apiKey={apiKey}
          hasUsableResearch={hasUsableResearch}
          onOpenSettings={() => setSettingsOpen(true)}
          onClearMessage={() => setUiMessage(null)}
          analysisStatus={analysisStatus}
          onBackToUpload={returnToUpload}
          onContinue={() => {
            setSelectedFileId(null);
            setWorkflow("decision");
          }}
        />

        {workflow !== "results" && rightPanelOpen && (
          <RightPanel onCollapse={() => setRightPanelOpen(false)} />
        )}

        {workflow !== "results" && !rightPanelOpen && (
          <button
            onClick={() => setRightPanelOpen(true)}
            className="absolute right-3 top-4 z-30 rounded border border-gray-200 bg-white p-1 text-gray-500 shadow-sm hover:text-gray-900"
            aria-label="Expand right panel"
          >
            <CollapseIcon className="h-4 w-4" direction="left" />
          </button>
        )}

        <SettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onValidated={handleApiKeyValidated}
          onCleared={handleApiKeyCleared}
        />

        {privacyDialogOpen && (
          <PrivacyDisclosureModal
            onCancel={handlePrivacyCancel}
            onAcknowledge={handlePrivacyAcknowledge}
          />
        )}

        <ContactSupportModal
          isOpen={supportOpen}
          onClose={() => setSupportOpen(false)}
        />

        <AboutModal
          isOpen={aboutOpen}
          onClose={() => setAboutOpen(false)}
        />
      </div>
    </div>
  );
}
