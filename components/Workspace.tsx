"use client";

import React from 'react';
import UploadPanel, { UploadPanelHandle, ResearchFile } from "../components/UploadPanel";
import ResultsScreen from "../components/ResultsScreen";
import DecisionContext, { DecisionContextData } from "../components/DecisionContext";
import type { AnalysisResult, AnalysisProgress } from "../lib/analysisPipeline";
import type { CoverageManifest } from "../lib/documentSegments";

interface WorkspaceProps {
  uploadPanelRef: React.RefObject<UploadPanelHandle | null>;
  workflow: "upload" | "decision" | "results";
  corpus: ResearchFile[];
  setCorpus: React.Dispatch<React.SetStateAction<ResearchFile[]>>;
  analysisResult: AnalysisResult | null;
  analysisProgress: AnalysisProgress | null;
  coverageManifest: CoverageManifest | null;
  selectedFile: ResearchFile | null;
  onBackToUpload?: () => void;
  onContinue?: () => void;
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
  onOpenSettings?: () => void;
  onClearMessage?: () => void;
  hasApiKey?: boolean;
  apiKey?: string;
  hasUsableResearch?: boolean;
}

const DocumentPreview = ({ file }: { file: ResearchFile }) => (
  <div className="flex flex-col h-full p-8 bg-slate-50 overflow-hidden">
    <div className="flex items-center justify-between mb-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{file.name}</h2>
        <p className="text-sm text-slate-500 uppercase tracking-wider">{file.type}</p>
      </div>
    </div>
    <div className="flex-1 bg-white border border-slate-200 rounded-lg p-6 shadow-sm overflow-y-auto">
      <div className="flex flex-col h-full">
        <div className="border-b px-8 py-5">
          <h2 className="font-semibold text-lg">{file.name}</h2>
          <p className="text-sm text-gray-500">{file.type}</p>
        </div>
        {file.extraction?.notes && file.extraction.notes.length > 0 && (
          <div className="mx-8 mt-4 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-800">
            {file.extraction.notes.map((note, index) => (
              <p key={index}>{note}</p>
            ))}
          </div>
        )}
        {file.error && (
          <div className="mx-8 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs leading-5 text-red-700">
            {file.error}
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-8 py-6">
          {file.content ? (
            <div className="whitespace-pre-wrap text-[15px] leading-7 text-gray-700">
              {file.content}
            </div>
          ) : (
            <div className="text-gray-400">No extracted content found.</div>
          )}
        </div>
      </div>
    </div>
  </div>
);

const Workspace = ({
  uploadPanelRef,
  workflow,
  selectedFile,
  corpus,
  setCorpus,
  analysisResult,
  analysisProgress,
  coverageManifest,
  onBackToUpload,
  onContinue,
  onAnalyze,
  formData,
  onFormDataChange,
  loading,
  uiMessage,
  analysisStatus,
  onOpenSettings,
  onClearMessage,
  hasApiKey,
  apiKey = "",
  hasUsableResearch
}: WorkspaceProps) => {
  if (workflow === "results") {
    return (
      <main className="flex-1 overflow-y-auto bg-slate-50">
        <ResultsScreen
          analysisResult={analysisResult}
          corpus={corpus}
          coverageManifest={coverageManifest}
          apiKey={apiKey}
          decisionContext={formData}
          onBack={onBackToUpload || (() => {})}
          onOpenSettings={onOpenSettings}
        />
      </main>
    );
  }

  if (workflow === "decision" && selectedFile) {
    return <DocumentPreview file={selectedFile} />;
  }

  if (workflow === "decision") {
    return (
      <main className="flex-1 bg-white flex flex-col min-h-0">
        <div data-workspace-scroll className="flex-1 overflow-y-auto">
          <DecisionContext
            onAnalyze={onAnalyze}
            formData={formData}
            onFormDataChange={onFormDataChange}
            loading={loading}
            uiMessage={uiMessage}
            analysisStatus={analysisStatus}
            analysisProgress={analysisProgress}
            coverageManifest={coverageManifest}
            onOpenSettings={onOpenSettings}
            hasUsableResearch={hasUsableResearch}
            onClearMessage={onClearMessage}
            hasApiKey={hasApiKey}
          />
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 bg-white flex flex-col min-h-0 overflow-hidden relative">
      <div className="flex-1 overflow-y-auto relative pb-6">
        <div className="flex flex-col items-center px-8 pt-8 pb-8 z-10 w-full max-w-[900px] mx-auto">
          <h1 className="text-[42px] font-bold text-gray-900 mb-4 text-center tracking-tight">
            Transform Research Into Decisions
          </h1>

          <p className="text-[17px] text-gray-600 mb-8 text-center max-w-2xl">
            Upload reports, research papers, strategy decks, and competitor analyses to build evidence-based decisions.
          </p>

          <div className="bg-[#f8fafc] border border-gray-200 rounded-2xl p-6 mb-8 w-full max-w-[480px] shadow-sm">
            <h3 className="text-[18px] font-bold text-gray-900 mb-4 text-center leading-snug">
              Most AI tools answer questions.<br />
              InsightLens helps answer:
            </h3>

            <ul className="space-y-3 px-6">
              <li className="flex items-center gap-3 text-[14px] text-gray-700 font-medium">
                <span className="w-5 h-5 rounded-full border-2 border-[#2563eb] text-[#2563eb] flex items-center justify-center text-xs font-bold shrink-0">
                  ✓
                </span>
                Do we have enough evidence?
              </li>

              <li className="flex items-center gap-3 text-[14px] text-gray-700 font-medium">
                <span className="w-5 h-5 rounded-full border-2 border-[#2563eb] text-[#2563eb] flex items-center justify-center text-xs font-bold shrink-0">
                  ✓
                </span>
                What are we missing?
              </li>

              <li className="flex items-center gap-3 text-[14px] text-gray-700 font-medium">
                <span className="w-5 h-5 rounded-full border-2 border-[#2563eb] text-[#2563eb] flex items-center justify-center text-xs font-bold shrink-0">
                  ✓
                </span>
                What should we do next?
              </li>
            </ul>
          </div>

          <UploadPanel
            ref={uploadPanelRef}
            corpus={corpus}
            setCorpus={setCorpus}
            onContinue={onContinue}
          />
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-gray-100 py-3 px-6 z-20 shadow-[0_-4px_10px_-2px_rgba(0,0,0,0.03)] w-full">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <div className="bg-[#f1f5f9] text-[#475569] font-bold text-[11px] tracking-widest px-3 py-1.5 rounded-md">
            HOW IT WORKS
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full border-2 border-[#2563eb] text-[#2563eb] flex items-center justify-center font-bold text-[13px]">
              1
            </div>
            <span className="text-[14px] font-bold text-slate-900">
              Upload Research
            </span>
          </div>

          <div className="text-slate-300 text-xl">→</div>

          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full border-2 border-slate-300 text-slate-500 flex items-center justify-center font-bold text-[13px]">
              2
            </div>
            <span className="text-[14px] font-semibold text-slate-600">
              Build Corpus
            </span>
          </div>

          <div className="text-slate-300 text-xl">→</div>

          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full border-2 border-slate-300 text-slate-500 flex items-center justify-center font-bold text-[13px]">
              3
            </div>
            <span className="text-[14px] font-semibold text-slate-600">
              Analyze &amp; Decide
            </span>
          </div>
        </div>
      </div>
    </main>
  );
};

export default Workspace;
