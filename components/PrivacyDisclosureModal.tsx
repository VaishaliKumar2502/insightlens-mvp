"use client";

import React, { useState } from "react";
import { ShieldCheck, X } from "lucide-react";

interface PrivacyDisclosureModalProps {
  onCancel: () => void;
  onAcknowledge: () => void;
}

export default function PrivacyDisclosureModal({
  onCancel,
  onAcknowledge,
}: PrivacyDisclosureModalProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={(event) => event.target === event.currentTarget && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-disclosure-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6 pb-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="privacy-disclosure-title" className="text-xl font-bold text-slate-900">
                Before sending documents to Google Gemini
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Please review how your documents and decision context leave this browser.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close privacy disclosure"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 pt-5">
          <p className="text-sm leading-7 text-slate-700">
            InsightLens extracts text from your selected documents in your browser, including local
            OCR for scanned pages. When you start analysis, the extracted document text and your
            decision context are sent directly from your browser to Google Gemini using your
            configured API key.
          </p>

          <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-700">
            <li className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              InsightLens does not use its own application server to receive that Gemini request.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              Google&apos;s applicable terms and your Google account or service tier determine how
              submitted content is handled by Google.
            </li>
            <li className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
              Do not submit sensitive, personal, or confidential documents unless your Google terms
              and service tier permit that handling.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              Use synthetic or properly redacted documents for the public demo.
            </li>
          </ul>

          <p className="mt-4 text-xs leading-6 text-slate-500">
            Uploaded documents, extracted text, and decision content are kept in the current
            application state rather than saved to browser storage. This acknowledgement applies to
            analysis requests in this browser session and you will be asked again after reloading.
          </p>

          <label className="mt-5 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-950">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 accent-blue-600"
            />
            <span>
              I understand that extracted document text and decision context will be sent to Google
              Gemini, and I have the right to submit these documents.
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 p-5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onAcknowledge}
            disabled={!acknowledged}
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            Acknowledge and continue
          </button>
        </div>
      </div>
    </div>
  );
}
