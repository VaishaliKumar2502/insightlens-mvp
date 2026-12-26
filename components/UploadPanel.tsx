"use client";

import React, { useRef, useCallback, useImperativeHandle, forwardRef, useMemo, useState } from 'react';
import { FileUp, Trash2, CheckCircle2, Loader2, Check, FolderOpen, FileText, File } from 'lucide-react';
import { extractDocumentSegments } from '../lib/documentParser';
import {
  DocumentExtraction,
  DocumentSegment,
  formatBytes,
  formatLocation,
  PIPELINE_LIMITS,
  PipelineLimitError,
} from '../lib/documentSegments';

export interface ResearchFile {
  id: string;
  name: string;
  type: string;
  size: number;
  content: string;
  segments: DocumentSegment[];
  extraction?: DocumentExtraction;
  stage?: string;
  selected: boolean;
  status: 'pending' | 'uploading' | 'completed' | 'failed';
  progress: number;
  uploadedAt: Date | string;
  error?: string;
}

export interface UploadPanelHandle {
  triggerUpload: () => void;
}

interface UploadPanelProps {
  corpus: ResearchFile[];
  setCorpus: React.Dispatch<React.SetStateAction<ResearchFile[]>>;
  onContinue?: () => void;
}

function buildPreviewText(extraction: DocumentExtraction): string {
  return extraction.segments
    .map((segment) => {
      const header = `[${extraction.filename} — ${formatLocation(segment.location)} | ${segment.extractionMethod}]`;
      if (segment.state === "blank") return `${header}\n[Blank unit]`;
      if (segment.state === "extraction-failed" || segment.state === "ocr-failed") {
        return `${header}\n[Unavailable: ${segment.error ?? "extraction failed"}]`;
      }
      return `${header}\n${segment.text}`;
    })
    .join("\n\n");
}

const UploadPanel = forwardRef<UploadPanelHandle, UploadPanelProps>(({ corpus, setCorpus, onContinue }, ref) => {
  const [loadingSamples, setLoadingSamples] = React.useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isUploading = useMemo(() => corpus.some(f => f.status === 'uploading' || f.status === 'pending'), [corpus]);
  const selectedCompletedFiles = useMemo(
    () => corpus.filter(f => f.status === 'completed' && f.selected && f.extraction?.completed),
    [corpus]
  );
  const hasFiles = corpus.length > 0;
  const isCorpusReady = selectedCompletedFiles.length > 0 && !isUploading;

  useImperativeHandle(ref, () => ({
    triggerUpload: () => !isUploading && fileInputRef.current?.click(),
  }));

  const handleFiles = useCallback((selectedFiles: FileList | File[]) => {
    setSampleError(null);
    const incoming = Array.from(selectedFiles);
    if (incoming.length === 0) return;

    const existingBytes = corpus.reduce((sum, file) => sum + file.size, 0);
    const incomingBytes = incoming.reduce((sum, file) => sum + file.size, 0);

    if (corpus.length + incoming.length > PIPELINE_LIMITS.maxFiles) {
      setSampleError(
        `Adding these files would exceed the ${PIPELINE_LIMITS.maxFiles}-file corpus limit. No files were added and no content was truncated.`
      );
      return;
    }

    if (existingBytes + incomingBytes > PIPELINE_LIMITS.maxTotalBytes) {
      setSampleError(
        `Adding these files would exceed the ${formatBytes(PIPELINE_LIMITS.maxTotalBytes)} total corpus limit ` +
        `(current ${formatBytes(existingBytes)} plus ${formatBytes(incomingBytes)}). No files were added and no content was truncated.`
      );
      return;
    }

    const batch = incoming.map((file) => {
      const id = Math.random().toString(36).substr(2, 9);
      const newFile: ResearchFile = {
        id,
        name: file.name,
        type: file.type,
        size: file.size,
        content: '',
        segments: [],
        selected: true,
        status: 'uploading',
        progress: 0,
        uploadedAt: new Date(),
      };
      return { file, entry: newFile };
    });

    setCorpus(prev => [...prev, ...batch.map((item) => item.entry)]);

    (async () => {
      for (const { file, entry } of batch) {
        try {
          const extraction = await extractDocumentSegments(file, entry.id, (stage) => {
            setCorpus(prev => prev.map(item => item.id === entry.id ? { ...item, stage } : item));
          });
          const content = buildPreviewText(extraction);
          setCorpus(prev => prev.map(item =>
            item.id === entry.id
              ? {
                  ...item,
                  status: extraction.completed ? "completed" : "failed",
                  progress: 100,
                  content,
                  segments: extraction.segments,
                  extraction,
                  stage: undefined,
                  error: extraction.error,
                }
              : item
          ));
        } catch (error) {
          console.error(`Failed to process ${file.name}`, error);
          const message =
            error instanceof PipelineLimitError || error instanceof Error
              ? error.message
              : "Unknown error";

          setCorpus(prev =>
            prev.map(item =>
              item.id === entry.id
                ? {
                    ...item,
                    status: "failed",
                    progress: 100,
                    stage: undefined,
                    error: message,
                  }
                : item
            )
          );
        }
      }
    })();
  }, [corpus, setCorpus]);

  const loadSampleProject = async () => {
    setLoadingSamples(true);
    setSampleError(null);
    const sampleFiles = [
      { name: 'Synthetic Employment Agreement.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      { name: 'Synthetic Insurance Claim Form.pdf', type: 'application/pdf' },
      { name: 'Synthetic Meeting Notes.txt', type: 'text/plain' },
      { name: 'Synthetic Competitor Analysis.pdf', type: 'application/pdf' },
    ];

    try {
      const filesToProcess = await Promise.all(
        sampleFiles.map(async (f) => {
          const response = await fetch(`/sample-project/${f.name}`);

          if (!response.ok) {
            throw new Error(`${f.name} could not be loaded (HTTP ${response.status}).`);
          }

          const blob = await response.blob();
          return new window.File([blob], f.name, { type: f.type });
        })
      );
      handleFiles(filesToProcess);
    } catch (e) {
      console.error("Failed to load samples", e);
      const message = e instanceof Error ? e.message : "Unknown error";
      setSampleError(`Sample project could not be loaded: ${message} No sample files were added.`);
    } finally {
      setLoadingSamples(false);
    }
  };

  const removeFile = (id: string) => {
    setCorpus(prev => prev.filter(f => f.id !== id));
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isUploading) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading || !event.dataTransfer.files.length) return;
    handleFiles(event.dataTransfer.files);
  };

  return (
    <div className="w-full max-w-2xl mx-auto p-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        accept=".pdf,.docx,.txt"
        onChange={(e) => {
          if (e.target.files) {
            const selectedFiles = Array.from(e.target.files);
            e.target.value = "";
            handleFiles(selectedFiles);
          }
        }}
      />

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-2xl bg-white shadow-sm border transition-all p-10 flex flex-col items-center text-center ${
          isDragging ? "border-blue-500 bg-blue-50" : "border-slate-200"
        }`}
      >
        {isCorpusReady ? (
          <>
            <div className="flex items-center gap-2 text-green-600 font-bold text-xl mb-4">
              <Check className="h-6 w-6" />
              Research Corpus Ready
            </div>
            <p className="text-slate-600 font-medium mb-6">
              {selectedCompletedFiles.length} Sources Selected
            </p>
            <button
              onClick={onContinue}
              className="w-full bg-[#2563eb] hover:bg-blue-700 text-white rounded-lg py-3 font-semibold transition-colors shadow-sm"
            >
              Continue
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-all shadow-sm"
            >
              Add More Sources
            </button>
          </>
        ) : (
          <>
            <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-blue-50">
              <FileUp className="h-8 w-8 text-blue-600" />
            </div>

            <h2 className="text-2xl font-bold text-slate-900">
              Upload Research / Drag &amp; Drop Files
            </h2>

            <p className="mt-2 text-slate-500 mb-8">
              Select files from your computer or workspace
            </p>

            <div className="flex flex-col gap-3 w-full max-w-sm">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="w-full rounded-xl bg-blue-700 px-6 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-all shadow-sm"
              >
                Upload Sources
              </button>

              <button
                onClick={loadSampleProject}
                disabled={isUploading || loadingSamples}
                className="w-full rounded-xl border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-all flex items-center justify-center gap-2 shadow-sm"
              >
                {loadingSamples ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderOpen className="w-4 h-4" />
                )}
                Load Synthetic Sample Project
              </button>
            </div>

            <p className="mt-8 text-slate-500 text-sm font-medium">
              Load a synthetic sample project with fictional names and details to try the platform
              instantly.
            </p>
            <p className="mt-2 max-w-md text-xs leading-5 text-slate-500">
              Use synthetic or properly redacted documents for the public demo. The sample documents
              are fictional and are not legal, insurance, financial, or professional advice.
            </p>

            <div className="mt-6 flex justify-center items-center gap-8">
              {[
                { label: 'PDF', icon: File },
                { label: 'DOCX', icon: FileText },
                { label: 'TXT', icon: FileText },
              ].map((item) => (
                <div key={item.label} className="group flex items-center gap-2 text-slate-400 hover:text-blue-600 transition-colors cursor-default">
                  <item.icon className="w-4 h-4 text-blue-400 group-hover:text-blue-600 transition-colors" />
                  <span className="text-xs font-bold uppercase tracking-wider">{item.label}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {sampleError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {sampleError}
        </div>
      )}

      {hasFiles && (
        <div className="mt-8 space-y-3">
          <h3 className="font-semibold text-slate-900 text-sm">
            Recently Added
          </h3>
          {corpus.map((f) => (
            <div
              key={f.id}
              className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-lg"
            >
              {f.status === "completed" ? (
                <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
              ) : f.status === "failed" ? (
                <FileText className="w-5 h-5 text-red-500 shrink-0" />
              ) : (
                <Loader2 className="w-5 h-5 text-blue-500 animate-spin shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-700 truncate">
                  {f.name}
                </p>
                {f.stage && (
                  <p className="text-xs text-blue-600 mt-1">{f.stage}</p>
                )}
                {f.status === "failed" && f.error && (
                  <p className="text-xs text-red-600 mt-1 leading-5">
                    {f.error}
                  </p>
                )}
                {f.status === "completed" && f.extraction && (
                  <p className="text-xs text-slate-500 mt-1">
                    {f.segments.length} source segment(s){f.extraction.pageCount ? `, ${f.extraction.pageCount} PDF page(s)` : ""}
                  </p>
                )}
                <div className="w-full bg-slate-100 h-1.5 mt-1 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      f.status === "completed"
                        ? "bg-green-500"
                        : f.status === "failed"
                        ? "bg-red-500"
                        : "bg-blue-600"
                    }`}
                    style={{ width: `${f.status === "failed" ? 100 : f.progress}%` }}
                  />
                </div>
              </div>
              <button
                onClick={() => removeFile(f.id)}
                className="text-slate-400 hover:text-red-500 p-1 shrink-0"
                aria-label={`Remove ${f.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

UploadPanel.displayName = 'UploadPanel';
export default UploadPanel;
