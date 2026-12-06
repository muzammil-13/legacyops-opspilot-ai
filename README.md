# LegacyOps / OpsPilot AI

**Voice-Powered Enterprise Incident & Knowledge Assistant** built for the *Build with Google Gemini* hackathon.

OpsPilot AI pairs a dark enterprise incident war-room console with real-time browser speech interaction, grounded runbook intelligence, strict human-in-the-loop write governance, and live per-incident cost and MTTR ROI telemetry.

> **Safety & Compliance Notice:** This Proof of Concept (PoC) uses **100% synthetic and mocked enterprise batch data**. It does not reference any real company names, clients, mainframes, internal systems, or confidential employee information.

---

## Key Capabilities

### 1. Live Mid-Sentence Barge-In (Voice War-Room Mode)
- Integrates the browser **Web Speech API** (`SpeechRecognition` + `SpeechSynthesis`) with server-side Gemini API calls for hands-free spoken incident triage.
- Features an animated real-time voice waveform visualizer and a prominent **Interrupt & Speak (Barge-In)** button that cancels ongoing AI speech playback mid-sentence and immediately starts listening to the operator's interruption.
- Includes one-click sample voice prompt chips (`"Why did Payroll Batch 17 fail?"`, `"How many times did this happen in 90 days?"`, `"What is the business impact and fix?"`, `"Yes, submit the P2 ticket now"`) so evaluators can test the complete conversation and barge-in workflow with or without a microphone.

### 2. Strict Human-in-the-Loop Governance Before Writes
- The copilot **never auto-submits** incident tickets to ServiceNow or Jira.
- Diagnostic turns keep the Draft P2 Incident Ticket locked in `Write Blocked — Awaiting Verbal Confirmation` and explicitly prompt: *"Shall I submit this P2 ticket now?"*
- A dual-layer safeguard (structured model confirmation flag plus deterministic server-side confirmation intent check) ensures ticket **`INC009104`** unlocks and logs with a UTC audit trail **only** after explicit verbal confirmation (`"Yes, submit the P2 ticket now"`) or clicking **Confirm & Submit Ticket**.

### 3. Real-Time Per-Incident Cost & ROI Telemetry Bar
- Persistent top strip metering live **Per-Incident API Cost (USD)**, cumulative **Tokens Used** (`prompt / output`), **Response Latency (ms)**, and **MTTR Time Saved** (`28 mins -> 25 secs`).

### 4. Multimodal Screenshot Inspection & High-Thinking Mode
- **Fast Voice vs. High Thinking Toggle:** Switch between low-latency voice turns (`ThinkingLevel.LOW`) and deep root-cause synthesis (`ThinkingLevel.HIGH`) on `gemini-4-hydrogen`.
- **Log Screenshot Vision Analysis:** Upload any terminal/error screenshot—or click **Scan Capture** to run Gemini Vision on an in-browser generated synthetic batch terminal capture—to extract error codes and correlate with `SOP-APP-204`.

### 5. Copyable Executive Stakeholder Update
- Translates the technical batch failure into plain business language for leadership, dynamically reflects ticket confirmation status, supports AI refresh, and copies to clipboard in one click.

---

## Pre-Loaded Synthetic Knowledge Base

All Gemini responses are grounded strictly in the following synthetic dataset:

- **Active Failure Log:**
  - `ERROR_CODE`: `APP-204`
  - `PROCESS`: `PAYROLL_BATCH_17`
  - `TIMESTAMP`: `2026-12-06 04:12:18 UTC`
  - `MESSAGE`: `Invalid numeric field detected in employee feed (Record #1042, Field: GROSS_COMP).`
- **Matched SOP Runbook (`SOP-APP-204`):**
  - **Cause:** Occurs when malformed employee records are received from upstream HR feed systems.
  - **Business Impact:** Bi-weekly payroll processing delayed for approximately 1,500 employees; SLA breach in 45 minutes.
  - **Recommended Action:** Validate employee file schema, quarantine/fix Record #1042, and rerun `PAYROLL_BATCH_17`.
- **90-Day Incident History:**
  - 3 similar `APP-204` incidents (`INC008412`, `INC008749`, `INC008931`), **28-minute** average manual MTTR, **93%** root-cause match confidence.

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Web Speech API (`SpeechRecognition`, `SpeechSynthesis`)
- **Backend:** Express + Vite middleware (`server.ts`) running on port `3000`
- **AI SDK:** `@google/genai` server-side client (`gemini-4-hydrogen` with structured JSON `responseSchema`, configurable `ThinkingLevel.LOW` / `ThinkingLevel.HIGH`, and multimodal `inlineData` image analysis)

### Server API Routes

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/copilot/turn` | `POST` | Grounded multi-turn voice/text triage, structured confirmation governance check, token & latency metering |
| `/api/copilot/analyze-image` | `POST` | Multimodal terminal/log screenshot inspection correlated against `SOP-APP-204` |
| `/api/copilot/executive-update` | `POST` | Generates a refreshed plain-business-language leadership advisory |

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your Gemini API key:
   ```bash
   GEMINI_API_KEY="your_gemini_api_key"
   ```

3. **Run the development server (port 3000):**
   ```bash
   npm run dev
   ```

4. **Type-check and build for production:**
   ```bash
   npm run lint
   npm run build
   ```

---

## Judge Demo Walkthrough

1. **Triage:** Click **Speak to Copilot** (or select `"Why did Payroll Batch 17 fail?"`) to hear OpsPilot diagnose `APP-204` from `SOP-APP-204` and ask whether to submit the P2 ticket. Notice the Right Panel ticket remains **Write Blocked**.
2. **Test Live Barge-In:** While OpsPilot is still speaking, click **Interrupt & Speak (Barge-In)** (or click `"How many times did this happen in 90 days?"`) to immediately cut off playback mid-sentence and pivot the conversation.
3. **Test Multimodal Vision / High Thinking (Optional):** Click **Scan Capture** (or **Upload Log**) to inspect a synthetic terminal capture, or toggle **High Thinking** for deeper root-cause guardrails.
4. **Confirm Ticket Governance:** Say or click `"Yes, submit the P2 ticket now"` (or click **Confirm & Submit Ticket**). Ticket **`INC009104`** unlocks, turns green with a UTC audit timestamp, and updates both the Executive Stakeholder Update and live MTTR metrics.
5. **Copy Executive Update & Replay:** Click **Copy Update** to copy the plain-English stakeholder brief, or click **Reset Session** in the header to replay the demo from the locked state.
