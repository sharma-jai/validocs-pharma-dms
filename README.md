# ValiDocs eDMS — 21 CFR Part 11 Pharmaceutical Document Management System

A demo-ready, full-stack **Pharmaceutical & Life Sciences Document Management System** built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, and **Prisma (SQLite local / PostgreSQL production-ready)**.

## Key 21 CFR Part 11 & Pharma Capabilities

- **Document Lifecycle Management:** Controlled numbering (`SOP-MFG-001`, `BMR-PRD-204`, `WI-QC-009`), major/minor versioning, Check-Out/Check-In locking with mandatory *Reason for Change*, `DRAFT → IN_REVIEW → PENDING_FINAL_APPROVAL → EFFECTIVE → SUPERSEDED / OBSOLETE` transitions, and automatic superseding of prior effective versions.
- **Parallel Multi-Reviewer Approval Workflows:** Route documents simultaneously to multiple cross-functional reviewers (Manufacturing, Regulatory Affairs, QC). The **Final QA Approval Gate** stays strictly **LOCKED** until 100% of assigned parallel reviewers sign.
- **21 CFR Part 11 Electronic Signatures (§11.50 / §11.70 / §11.200):** Credential re-authentication (email + password verification), legal attestation statement, explicit signature meaning, UTC timestamp, and SHA-256 cryptographic binding to the exact document version hash.
- **Immutable Hash-Chained Audit Trail (§11.10(e)):** Append-only audit log recording logins, failed attempts, lockouts, edits, `.docx` exports/imports, workflow transitions, and e-signatures. Each record is linked via SHA-256 (`prevHash → entryHash`) with a live **Verify SHA-256 Chain Integrity** button and CSV export.
- **Microsoft Word (`.docx`) Creation, Editing & Integration:**
  - Built-in controlled rich Word editor (`TipTap`) with Pharma header block and ribbon toolbar.
  - Real bidirectional `.docx` import (`mammoth`) and controlled `.docx` export (`docx`) with GMP metadata header tables and an appended 21 CFR Part 11 Electronic Signature Manifestation table.
  - Configurable **ONLYOFFICE Docs Server / Microsoft 365 WOPI** enterprise mode in `Admin → Word Configuration`.
- **Document Comparison (Redlining):** Word-level Unified Redline view (insertions/deletions) and Side-by-Side Split diff between any two versions with change metrics.
- **RBAC & Secure Login Controls:** 5 roles (`ADMIN`, `AUTHOR`, `REVIEWER`, `APPROVER`, `READER`), failed-login lockout (locks after 5 attempts), admin unlock, and live session inactivity auto-lock countdown.

## Quick Start (Local Demo with SQLite)

```bash
npm install
npx prisma db push
npx tsx prisma/seed.ts
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Switching to PostgreSQL (Neon / Supabase / Render / RDS)

1. In `prisma/schema.prisma`, change:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. Set `DATABASE_URL="postgresql://..."` in `.env` (or your hosting provider's environment variables).
3. Run `npx prisma db push` and `npx tsx prisma/seed.ts`.

## Demo Credentials (Password for all: `PharmaDemo2026!`)

| Persona | Email | Role | Best Demo Scenario |
|---|---|---|---|
| **Dr. Robert Alvarez** | `qa.approver@validocs-pharma.com` | `APPROVER` | Sign Final QA Approval on `BMR-PRD-204 v2.0` (all 3 parallel reviews already approved!) |
| **David Chen** | `reviewer.reg@validocs-pharma.com` | `REVIEWER` | Compare `SOP-MFG-001` v1.0 vs v1.1 and apply Parallel Review Part 11 e-signature |
| **Dr. Hannah Brooks** | `reviewer.qc@validocs-pharma.com` | `REVIEWER` | Complete final remaining parallel review on `SOP-MFG-001 v1.1` to unlock Final QA Gate |
| **Marcus Sterling** | `author@validocs-pharma.com` | `AUTHOR` | Edit `WI-QC-009 v0.2` in Word Editor, import/export `.docx`, launch a new Parallel Workflow |
| **Dr. Elena Vance** | `admin@validocs-pharma.com` | `ADMIN` | Manage RBAC roles, unlock locked accounts, verify SHA-256 audit chain, configure Word mode |
