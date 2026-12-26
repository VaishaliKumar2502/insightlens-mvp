# InsightLens

**An evidence-grounded decision brief over multiple research documents, built with a bring-your-own Gemini API key.**

InsightLens turns selected PDF, DOCX, and TXT sources into a structured decision brief: a recommendation, findings, risks, contradictions, alternatives, missing evidence, decision-changing gaps, next steps, and a deterministic readiness assessment. Every cited passage is checked against the extracted source text, and the user can ask bounded follow-up questions over locally retrieved source passages.

> **Live demo:** https://insightlens-mvp.vercel.app/

The public demo requires your own Google Gemini API key. Use synthetic or properly redacted documents.

---

## Problem

Important decisions are usually spread across contracts, reports, policies, meeting notes, and research files. Summaries alone do not tell a decision-maker whether the evidence is complete, which conclusions are actually supported, where sources conflict, or what is still missing.

InsightLens is designed to make those gaps visible rather than hide them behind a single generated answer. It separates:

- **Extracted source evidence** — segmented documents with stable IDs and page, paragraph, or line locations.
- **Model-generated analysis** — structured findings, briefs, and suggested follow-ups.
- **Deterministic checks** — citation verification, coverage accounting, and the readiness gate, computed in application code.
- **Human judgment** — the final decision remains with the user.

---

## What It Does

- Extracts text in the browser from PDF, DOCX, and TXT files.
- Runs local OCR for scanned PDF pages using Tesseract.js.
- Builds a coverage manifest of every source segment and analysis chunk.
- Analyses bounded chunks sequentially with Gemini, then aggregates a structured decision brief.
- Validates every structured response with Zod schemas.
- Verifies citations against the actual extracted text, including document ID, filename, segment ID, location, and exact quotation.
- Computes Research Readiness, blockers, and criterion-based Evidence Coverage deterministically in application code.
- Displays invalid citations, extraction failures, blank pages, low-confidence extractions, OCR warnings, unresolved contradictions, and unanswered questions.
- Supports bounded, evidence-grounded follow-ups using local lexical retrieval over the analysed segments.
- Exports a decision brief PDF generated in the browser.

It does **not** provide a shared API key, server-side storage, accounts, cloud projects, a vector database, embeddings, automatic retries, fallback models, or hidden verification calls.

---

## Architecture

```mermaid
flowchart TD
    U[User selects PDF, DOCX, or TXT files] --> X[Browser extraction<br/>pdfjs-dist, mammoth, local Tesseract.js OCR]
    X --> S[Numbered source segments<br/>stable IDs and source locations]
    S --> C[Coverage manifest and bounded analysis chunks]
    C --> K[Sequential Gemini chunk analysis<br/>direct browser request with user API key]
    K --> A[Gemini aggregation request<br/>final decision brief JSON]
    A --> V[Zod schema validation and<br/>deterministic citation verification]
    V --> R[Deterministic readiness gate<br/>and criterion coverage]
    R --> UI[Decision Brief UI and local PDF export]
    UI --> Q[Follow-up question]
    Q --> L[Local lexical retrieval<br/>over analysed source segments]
    L --> F[Gemini follow-up request<br/>retrieved passages only]
    F --> FC[Strict citation validation<br/>against retrieved excerpts]
    FC --> UI
```

All document extraction, chunking, retrieval, citation validation, coverage computation, and PDF generation happen in the browser. Extracted text, prompts, and follow-up context are sent directly from the browser to Google Gemini using the user's key.

### Processing Flow

1. **Extraction and segmentation**
   - PDF pages are segmented per page using embedded text when available.
   - Pages without usable embedded text are candidates for local OCR.
   - DOCX paragraphs are extracted with `mammoth`.
   - TXT content is segmented by paragraphs, with a line-based fallback.
   - Each segment records a stable ID, source location, extraction method, quality metadata, and processing state.
2. **Coverage manifest and chunking**
   - Every accepted segment is recorded in a manifest with `pending-analysis`, `analyzed`, blank, failed, or OCR-failed states.
   - Segments are split exhaustively into chunks of at most 9,000 characters; content is not silently truncated.
   - Corpus limits are enforced before analysis.
3. **Chunk analysis**
   - Each chunk is sent sequentially to Gemini with the decision context and numbered decision questions/criteria.
   - Responses must match the structured chunk schema and pass Zod validation.
   - A failed or malformed chunk stops the analysis; no recommendation is shown from a partial run.
4. **Aggregation**
   - Validated chunk findings and the coverage manifest are sent to Gemini for a final structured brief.
   - The assembled result must pass the final analysis schema.
5. **Deterministic verification**
   - Citations are rechecked against the extracted segments, not trusted from the model response.
   - Question coverage, duplicate/unexpected question IDs, source coverage, and contradictions are evaluated in application code.
   - Readiness and Evidence Coverage are derived from those checks, not requested from the model.
6. **Results and follow-up**
   - The results view shows flagged citations, blockers, coverage criteria, and the full brief.
   - Follow-ups use local retrieval and a separate citation-restricted validation path.

### Citation Validation

The model supplies citations, but the application verifies each one against the source lookup:

- The document ID and filename must exist and match.
- The segment ID must belong to that document.
- The location must match the segment's real page, paragraph, or line location.
- The quotation must occur within that segment after whitespace normalization; the displayed quotation is taken from the source text.

Invalid references remain visible and are counted in the validation report and readiness blockers. The check validates exact quotation and source mapping, **not** whether the quotation logically proves the claim.

---

## Research Readiness and Evidence Coverage

Research Readiness is computed deterministically by `lib/readinessModel.ts`.

| State | Meaning |
| --- | --- |
| `INCOMPLETE` | Required processing, document, source-unit, chunk, or decision-question coverage did not complete. |
| `NOT_READY` | Processing completed, but an explicit criterion is unsupported, partially supported, or conflicting; an unresolved material contradiction remains; or a non-criterion decision question is not answered. |
| `REVIEW_REQUIRED` | No blocking readiness issue remains, but citation, extraction-quality, or criterion-confirmation flags require human review. |
| `EVIDENCE_COMPLETE_FOR_HUMAN_REVIEW` | All explicit criteria are covered, required processing and question results completed, and no blocking citation or contradiction flags remain. |

Only `EVIDENCE_COMPLETE_FOR_HUMAN_REVIEW` sets `canProceedToHumanReview` to `true`.

### Evidence Coverage

Evidence Coverage is **not** a probability that the recommendation is correct.

- Formula: `covered explicit criteria ÷ explicit criteria × 100`.
- Explicit criteria come from the decision form's **Decision Criteria** field.
- A criterion counts as covered only when its question result is `answered`, has at least one valid `direct-support` evidence reference, has no invalid citations, and is not conflicting or contradicted by an unresolved material finding.
- If no explicit criteria were supplied, criteria inferred from goals or constraints are marked as unconfirmed suggestions. They are excluded from the numerator and denominator, coverage is `0%`, and a confirmation blocker is added.
- The result schema explicitly records `calibratedCorrectnessProbabilityAvailable: false`. No statistically calibrated correctness probability is implemented.

---

## Evidence-Grounded Follow-Ups

Follow-ups are secondary to the decision brief and are deliberately bounded.

1. The user asks one question, up to 500 characters, in the current results view.
2. InsightLens searches the analysed source segments locally using lexical term matching and term-frequency/inverse-document-frequency-style scoring. No embeddings, vector database, or external retrieval provider is used.
3. At most 6 passages, 6,000 characters total, and 1,600 characters per passage are selected around query matches.
4. Only those retrieved passages and their stable evidence IDs, the original decision context, a bounded analysis summary, the question, and up to the last 2 in-memory follow-up exchanges are sent to Gemini.
5. The model must return a structured JSON response separating:
   - explicit findings supported by a `direct-support` quotation,
   - reasonable inferences supported by an `inference` or `partial-support` quotation,
   - statements not established by the retrieved passages,
   - information that would help resolve the question.
6. Every explicit or inferred claim must cite an exact quotation from a **retrieved excerpt only**. The validation lookup is restricted to those passages. If a claim has an invalid, missing, or insufficiently related citation, or its explicit/inference relationship is wrong, the whole follow-up is rejected rather than partially displayed.
7. If no passages are retrieved, no Gemini request is sent.

The UI keeps at most four follow-up turns in memory for the current results view. Follow-ups do not rerun the full analysis and are not a general-purpose document chatbot.

---

## Supported Files and Limits

Supported formats: **PDF, DOCX, TXT**.

| Limit | Value |
| --- | --- |
| Files per corpus | 20 |
| Maximum file size | 15 MB |
| Maximum total upload size | 40 MB |
| Maximum PDF pages | 300 |
| Maximum local-OCR pages per document | 40 |
| Maximum source segments | 2,000 |
| Maximum extracted characters | 400,000 |
| Characters per analysis chunk | 9,000 |
| Maximum analysis chunks | 60 |
| Explicit decision questions/criteria | 1–25 |

When a limit is exceeded, InsightLens rejects the input or stops the run rather than truncating content silently.

### Extraction and OCR Notes

- Text-based PDFs use embedded page text.
- Scanned or image-heavy PDF pages with insufficient embedded text are rendered locally and processed with Tesseract.js (English).
- Local OCR is intended for printed text, not handwriting, and may struggle with tables, complex layouts, stamps, or degraded scans.
- OCR-derived segments, low-confidence extractions, blank pages, and failed pages are recorded in the coverage manifest.
- OCR segments and uncertain extraction quality create quality blockers and require human verification against the original document.

---

## Privacy, API Key, and Cost

- **Bring your own key:** Add a Gemini API key in Settings. The key is validated against Google's Gemini API before saving.
- **Browser storage:** The API key is stored only in this browser's `localStorage` under `geminiApiKey`. It can be removed with **Remove saved API key**.
- **Direct requests:** Analysis, follow-up, and key-validation requests go directly from the browser to Google Gemini. InsightLens has no application API route or server-side database receiving document content.
- **Current-state documents:** Uploaded files, extracted text, decision context, analysis results, and follow-ups remain in React state for the current app session. They are not written to `localStorage`, `sessionStorage`, a database, or an application server.
- **First-analysis disclosure:** The first analysis request requires an explicit privacy acknowledgement explaining that extracted document text and decision context will be sent to Google Gemini. The acknowledgement is held in memory and resets on reload.
- **Follow-up quota notice:** Each results view requires a quota acknowledgement before the first follow-up. Follow-ups consume additional Gemini quota.
- **Google's handling:** Google's applicable terms and your Google account/service tier govern how submitted content is handled. Do not submit personal, confidential, or regulated documents unless your Google terms and service tier permit it. Use synthetic or properly redacted files for the public demo.
- **Quota and failures:** If quota, authentication, model access, network, safety, truncation, schema, or citation validation fails, the request stops without inventing an answer. InsightLens does not automatically retry, switch models/providers, or make hidden verification calls. It cannot reliably determine whether your Google project has billing enabled.
- **Shared devices:** Because the key is stored in browser storage, clear it after use on a shared device.

---

## Synthetic Sample Project

The public sample files are synthetic and use fictional names, organisations, dates, and amounts.

- `public/sample-project/Synthetic Employment Agreement.docx`
- `public/sample-project/Synthetic Insurance Claim Form.pdf`
- `public/sample-project/Synthetic Competitor Analysis.pdf`
- `public/sample-project/Synthetic Meeting Notes.txt`

Example walkthrough:

1. Open the app and add your Gemini API key in **Settings**.
2. Click **Load Synthetic Sample Project**.
3. Select `Synthetic Employment Agreement.docx`.
4. Enter a decision such as: **Should I sign this employment agreement?**
5. Add explicit decision criteria if you want Evidence Coverage to measure them.
6. Click **Analyze Research** and acknowledge the privacy disclosure on the first analysis.
7. Review the decision brief, Research Readiness, blockers, and citations.
8. Optionally ask a follow-up and acknowledge follow-up quota usage.
9. Click **Download PDF** to export the brief.

Sample output PDFs are in `docs/` and were generated from synthetic content.

---

## Application Preview

Additional screenshots are available in `docs/`.

| Landing Page | About InsightLens |
| --- | --- |
| <img src="docs/Upload panel 1.png" width="420"> | <img src="docs/About Page2.png" width="420"> |

| Research Corpus | Decision Context |
| --- | --- |
| <img src="docs/Research corpus ready.png" width="420"> | <img src="docs/Decision context screen 1.png" width="420"> |

| Research Readiness | Decision Brief |
| --- | --- |
| <img src="docs/Research readiness.png" width="420"> | <img src="docs/Decision Brief.png" width="420"> |

---

## Local Setup

### Prerequisites

- Node.js 20.9 or later (required by Next.js 16)
- npm
- A Google Gemini API key with access to the configured model, `gemini-2.5-flash`

No environment variables or `.env` file are required. The key is entered in the app UI.

### Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production Build

```bash
npm run build
npm run start
```

### Quality Checks

```bash
npm run lint
npx tsc --noEmit
```

There is no automated test suite or benchmark in this repository.

---

## Tech Stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16 App Router |
| Language | TypeScript (strict) |
| UI | React 19, Tailwind CSS 4 |
| AI provider | Google Gemini API, fixed model `gemini-2.5-flash` |
| Validation | Zod |
| PDF extraction | pdfjs-dist |
| DOCX extraction | mammoth |
| Local OCR | tesseract.js |
| PDF export | jsPDF |
| Icons | lucide-react |
| Hosting | Vercel (live demo) |

Key modules:

- `lib/geminiClient.ts` — shared Gemini request, error classification, response extraction, and secret redaction.
- `lib/documentParser.ts` — browser extraction and local OCR.
- `lib/documentSegments.ts` — segment types, limits, chunking, and coverage manifest.
- `lib/analysisPipeline.ts` — chunked analysis and aggregation.
- `lib/analysisSchema.ts` — strict response and result schemas.
- `lib/evidenceModel.ts` — decision questions and deterministic citation validation.
- `lib/readinessModel.ts` — readiness states, blockers, and Evidence Coverage.
- `lib/followUpPipeline.ts` — local retrieval, follow-up prompt, and strict excerpt validation.
- `components/ResultsScreen.tsx` and `components/FollowUpPanel.tsx` — decision brief and follow-up UI.
- `lib/decisionBriefPdf.ts` — local PDF export.

---

## Known Limitations

- **AI can still be wrong.** Schema validation and exact quotation checks improve traceability, but they do not prove that a claim is true, that the citation entails the claim, or that the recommendation is sound.
- **No calibrated confidence.** Evidence Coverage measures criterion coverage under the stated rule. It is not a correctness probability.
- **Extraction is imperfect.** Complex PDF layouts, tables, scanned pages, handwriting, and unusual DOCX structures may lose meaning or fail. OCR and low-confidence extraction flags require manual verification.
- **Bounded corpus.** Large or long corpora are rejected when they exceed the documented limits. There is no resumable analysis job or partial-brief mode.
- **Lexical follow-up retrieval.** Retrieval may miss synonyms, paraphrase, negation, or multi-hop questions. Follow-ups only see retrieved excerpts and cannot reliably answer questions whose evidence was not retrieved or establish absence from the full corpus.
- **Single provider and model.** Requests depend on Gemini availability, access, quota, and safety filtering. There is no fallback provider or model switch.
- **No persistence.** Reloading clears uploaded content, decision context, analysis results, and follow-up history; only the API key persists.
- **Prompt injection risk.** Prompts mark source text as untrusted material, but documents can still contain adversarial instructions. Output validation and human review remain necessary.
- **No automated evaluation.** This repository does not include a labelled benchmark establishing accuracy or comparing readiness behaviour to expert judgments.

---

## Roadmap Ideas

- Expanded, still-bounded research chat with stronger local retrieval and evaluation.
- PowerPoint export.
- Collaborative workspaces and optional cloud project persistence, which would require a separate backend and explicit data-handling design.
- An evaluation harness with labelled synthetic cases for citation precision, extraction quality, and readiness behaviour.
- Additional document formats and layout-aware extraction.

---

## Design Principles

- Evidence before opinion.
- Show uncertainty and missing evidence instead of hiding it.
- Keep deterministic checks separate from model-generated claims.
- Make the path from a claim to its source passage inspectable.
- Leave consequential decisions to human review.

---

## Disclaimer

InsightLens produces AI-generated decision support for research and review. It does not replace qualified legal, medical, financial, or other professional advice. Verify important claims against the original source documents before acting on them. Results and exported PDFs include a human-review notice.

---

## Author

**Vaishali Kumar**

Built for **Build With AI UAE Hackathon 2026**. Powered by **Google Gemini**.
