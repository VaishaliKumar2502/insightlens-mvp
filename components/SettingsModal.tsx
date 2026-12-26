"use client";

import React, { useState, useEffect, useRef } from 'react';

const CheckCircleIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const XCircleIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const SpinnerIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
);

const ArrowRightIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
  </svg>
);

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onValidated: (apiKey: string) => void;
  onCleared: () => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  onValidated,
  onCleared,
}: SettingsModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState<'idle' | 'validating' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [isInitialCheck, setIsInitialCheck] = useState(false);
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearNotice, setClearNotice] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus management and restore state on open
  useEffect(() => {
    if (!isOpen) return;

    const initTimer = setTimeout(() => {
      const savedKey = localStorage.getItem('geminiApiKey') || '';
      setHasSavedKey(Boolean(savedKey));
      setConfirmClear(false);
      setClearNotice(false);
      if (savedKey) {
        setIsInitialCheck(true);
        setApiKey(savedKey);
      } else {
        setIsInitialCheck(false);
        setApiKey('');
        setStatus('idle');
        setErrorMessage('');
      }
      inputRef.current?.focus();
    }, 0);

    return () => clearTimeout(initTimer);
  }, [isOpen]);

  // Handle Escape key and Focus Trap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const focusable = modalRef.current?.querySelectorAll('button, input, a') || [];
        if (focusable.length === 0) return;
        const first = focusable[0] as HTMLElement;
        const last = focusable[focusable.length - 1] as HTMLElement;

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    if (isOpen) document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Debounced auto-validation logic
  useEffect(() => {
    if (!isOpen) return;

    const trimmedKey = apiKey.trim();
    if (!trimmedKey) return;

    let isActive = true;

    const validate = async () => {
      setStatus('validating');
      try {
        // Using models list endpoint is lighter and universally correct for validating a Gemini key
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${trimmedKey}`);
        if (!isActive) return;

        if (response.ok) {
          setStatus('success');
          setErrorMessage('');
        } else {
          setStatus('error');
          if (response.status === 400 || response.status === 401) {
            setErrorMessage('Invalid or revoked Gemini API key.');
          } else if (response.status === 403 || response.status === 404) {
            setErrorMessage('Gemini model access is unavailable for this key.');
          } else if (response.status === 429) {
            setErrorMessage(
              'Gemini rate limit or quota reached. This check cannot continue within the available quota right now.'
            );
          } else {
            setErrorMessage(`Gemini key check failed (HTTP ${response.status}).`);
          }
        }
      } catch {
        if (!isActive) return;
        setStatus('error');
        setErrorMessage('Network unavailable. Please check your connection.');
      } finally {
        if (isActive) {
          setIsInitialCheck(false);
        }
      }
    };

    let timerId: ReturnType<typeof setTimeout>;

    if (isInitialCheck) {
      validate(); // Validate instantly if it's the saved key
    } else {
      timerId = setTimeout(validate, 600); // 600ms debounce
    }

    return () => {
      isActive = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [apiKey, isOpen, isInitialCheck]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setApiKey(e.target.value);
    setStatus('idle');
    setErrorMessage('');
    setIsInitialCheck(false);
    setClearNotice(false);
  };

  const handleSave = () => {
    if (status === 'success') {
      const finalKey = apiKey.trim();
      localStorage.setItem('geminiApiKey', finalKey);
      setHasSavedKey(true);
      setConfirmClear(false);
      setClearNotice(false);
      onValidated(finalKey);
    }
  };

  const handleClearSavedKey = () => {
    localStorage.removeItem('geminiApiKey');
    localStorage.removeItem('apiKeyValidated');
    setApiKey('');
    setStatus('idle');
    setErrorMessage('');
    setIsInitialCheck(false);
    setHasSavedKey(false);
    setConfirmClear(false);
    setClearNotice(true);
    onCleared();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={modalRef}
        className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <h2 id="modal-title" className="text-xl font-bold text-gray-900 mb-1">API Configuration</h2>
        <p className="text-sm text-gray-500 mb-4">Add your own Gemini API key to enable research analysis.</p>

        <div className="mb-5 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-900">
          Your key is stored locally in this browser&apos;s localStorage so you do not have to enter
          it each time. It is sent directly from your browser to Google Gemini for key validation
          and analysis; InsightLens does not store it on an application server. Documents, extracted
          text, and decision content are not stored in browser storage.
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="apiKeyInput" className="block text-sm font-medium text-gray-700 mb-1.5">
              Gemini API Key
            </label>
            <div className="relative">
              <input
                id="apiKeyInput"
                ref={inputRef}
                type="password"
                value={apiKey}
                onChange={handleInputChange}
                className="w-full pl-4 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition-all text-sm"
                placeholder="AIza..."
                autoComplete="off"
                spellCheck="false"
              />
            </div>

            {/* Validation Feedback States */}
            <div className="min-h-6 mt-2">
              {clearNotice && (
                <div
                  role="status"
                  className="flex items-center gap-1.5 text-sm text-green-700 font-medium"
                >
                  <CheckCircleIcon className="w-4 h-4" />
                  Saved Gemini API key removed from this browser.
                </div>
              )}
              {!clearNotice && status === 'validating' && (
                <div className="flex items-center gap-1.5 text-sm text-blue-600 font-medium">
                  <SpinnerIcon className="animate-spin w-3.5 h-3.5" />
                  {isInitialCheck ? 'Checking saved API key...' : 'Validating Gemini API key...'}
                </div>
              )}
              {!clearNotice && status === 'success' && (
                <div className="flex items-center gap-1.5 text-sm text-green-600 font-medium animate-in fade-in duration-200">
                  <CheckCircleIcon className="w-4 h-4" />
                  {isInitialCheck ? 'Saved API key is valid.' : 'Gemini API key validated successfully'}
                </div>
              )}
              {!clearNotice && status === 'error' && (
                <div className="flex items-center gap-1.5 text-sm text-red-600 font-medium animate-in fade-in duration-200">
                  <XCircleIcon className="w-4 h-4" />
                  {errorMessage}
                </div>
              )}
            </div>
          </div>

          <button
            onClick={handleSave}
            disabled={status !== 'success'}
            className="w-full bg-blue-600 text-white py-2.5 rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 transition-all active:scale-[0.98]"
          >
            Save Configuration
          </button>

          {hasSavedKey && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              {confirmClear ? (
                <div role="alertdialog" aria-label="Confirm API key removal">
                  <p className="text-sm font-medium text-slate-900">
                    Remove the saved Gemini API key from this browser?
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Analysis will remain unavailable until you add and save a key again.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleClearSavedKey}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      Yes, remove key
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">Saved API key</p>
                    <p className="text-xs leading-5 text-slate-600">
                      Stored in this browser&apos;s localStorage.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="shrink-0 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Remove saved API key
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            API usage is subject to your Google account, terms, and quota. InsightLens cannot
            reliably determine whether your Google project has billing enabled. If quota is
            exhausted, the current analysis cannot continue within the available quota;
            InsightLens does not retry automatically or switch models or providers. This
            application does not provide a shared or app-owned API key.
          </div>

          {/* Quick AI Studio Link */}
          <div className="pt-4 mt-2 border-t border-gray-100 flex items-center justify-between gap-3 text-sm">
            <span className="text-gray-500">Need a Gemini API key?</span>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 group transition-colors shrink-0"
            >
              Open Google AI Studio
              <ArrowRightIcon className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};



