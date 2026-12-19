import { PrismaClient } from "@prisma/client";
import {
  computeAuditEntryHash,
  computeContentHash,
  computeSignatureHash,
  hashPassword,
} from "../src/lib/crypto";
import { htmlToStructuredText } from "../src/lib/diff";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding ValiDocs eDMS (21 CFR Part 11 Pharma Demo)...");

  // Clear existing data in dependency order for idempotent seeding
  await prisma.documentComment.deleteMany();
  await prisma.approvalTask.deleteMany();
  await prisma.approvalWorkflow.deleteMany();
  await prisma.electronicSignature.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.documentVersion.deleteMany();
  await prisma.document.deleteMany();
  await prisma.securityPolicy.deleteMany();
  await prisma.user.deleteMany();

  // 1. Security Policy
  await prisma.securityPolicy.create({
    data: {
      id: "default",
      sessionTimeoutMinutes: 30,
      maxFailedLoginAttempts: 5,
      lockoutDurationMinutes: 30,
      passwordMinLength: 10,
      passwordExpiryDays: 90,
      requireSignatureReason: true,
      wordIntegrationMode: "BUILT_IN_DOCX",
      onlyofficeUrl: "",
    },
  });

  // 2. Users (Demo Password for all accounts: PharmaDemo2026!)
  const defaultPwdHash = hashPassword("PharmaDemo2026!");

  const admin = await prisma.user.create({
    data: {
      email: "admin@validocs-pharma.com",
      fullName: "Dr. Elena Vance",
      title: "Director of CSV & Quality Systems",
      department: "Validation & CSV",
      role: "ADMIN",
      passwordHash: defaultPwdHash,
      lastLoginAt: new Date("2026-12-19T08:15:00Z"),
    },
  });

  const author = await prisma.user.create({
    data: {
      email: "author@validocs-pharma.com",
      fullName: "Marcus Sterling",
      title: "Senior Manufacturing Process Engineer",
      department: "Sterile Manufacturing",
      role: "AUTHOR",
      passwordHash: defaultPwdHash,
      lastLoginAt: new Date("2026-12-19T08:40:00Z"),
    },
  });

  const revMfg = await prisma.user.create({
    data: {
      email: "reviewer.mfg@validocs-pharma.com",
      fullName: "Priya Patel",
      title: "Sterile Manufacturing Operations Lead",
      department: "Sterile Manufacturing",
      role: "REVIEWER",
      passwordHash: defaultPwdHash,
      lastLoginAt: new Date("2026-12-19T09:05:00Z"),
    },
  });

  const revReg = await prisma.user.create({
    data: {
      email: "reviewer.reg@validocs-pharma.com",
      fullName: "David Chen",
      title: "Regulatory Affairs Manager (FDA / EMA)",
      department: "Regulatory Affairs",
      role: "REVIEWER",
      passwordHash: defaultPwdHash,
      lastLoginAt: new Date("2026-12-18T16:30:00Z"),
    },
  });

  const revQc = await prisma.user.create({
    data: {
      email: "reviewer.qc@validocs-pharma.com",
      fullName: "Dr. Hannah Brooks",
      title: "Quality Control Microbiology Lead",
      department: "Quality Control",
      role: "REVIEWER",
      passwordHash: defaultPwdHash,
      lastLoginAt: new Date("2026-12-18T14:10:00Z"),
    },
  });

  const approver = await prisma.user.create({
    data: {
      email: "qa.approver@validocs-pharma.com",
      fullName: "Dr. Robert Alvarez",
      title: "VP of Quality Assurance (Final Approver)",
      department: "Quality Assurance",
      role: "APPROVER",
      passwordHash: defaultPwdHash,
      lastLoginAt: new Date("2026-12-19T07:50:00Z"),
    },
  });

  // Helper for hash-chained audit trail
  let seq = 0;
  let prevHash = "GENESIS_21CFR_PART11_VALIDOCS";
  async function addAudit(params: {
    timestamp: Date;
    actor: { id: string; fullName: string; email: string; role: string };
    category: string;
    action: string;
    documentId?: string;
    entityRef: string;
    fieldChanged?: string;
    oldValue?: string;
    newValue?: string;
    reason?: string;
  }) {
    seq += 1;
    const entryHash = computeAuditEntryHash({
      sequenceNumber: seq,
      timestampIso: params.timestamp.toISOString(),
      actorEmail: params.actor.email,
      category: params.category,
      action: params.action,
      entityRef: params.entityRef,
      fieldChanged: params.fieldChanged ?? "",
      oldValue: params.oldValue ?? "",
      newValue: params.newValue ?? "",
      reason: params.reason ?? "",
      prevHash,
    });
    await prisma.auditLog.create({
      data: {
        sequenceNumber: seq,
        timestamp: params.timestamp,
        actorId: params.actor.id,
        actorName: params.actor.fullName,
        actorEmail: params.actor.email,
        actorRole: params.actor.role,
        category: params.category,
        action: params.action,
        documentId: params.documentId ?? null,
        entityRef: params.entityRef,
        fieldChanged: params.fieldChanged ?? "",
        oldValue: params.oldValue ?? "",
        newValue: params.newValue ?? "",
        reason: params.reason ?? "",
        ipAddress: "10.24.8.14",
        prevHash,
        entryHash,
      },
    });
    prevHash = entryHash;
  }

  async function addSig(params: {
    documentId: string;
    versionId: string;
    signer: { id: string; fullName: string; email: string; title: string; role: string };
    meaning: string;
    comment: string;
    documentHash: string;
    signedAt: Date;
  }) {
    const signatureHash = computeSignatureHash({
      signerId: params.signer.id,
      signerEmail: params.signer.email,
      meaning: params.meaning,
      documentHash: params.documentHash,
      signedAtIso: params.signedAt.toISOString(),
    });
    return prisma.electronicSignature.create({
      data: {
        documentId: params.documentId,
        versionId: params.versionId,
        signerId: params.signer.id,
        signerFullName: params.signer.fullName,
        signerEmail: params.signer.email,
        signerTitle: params.signer.title,
        signerRole: params.signer.role,
        meaning: params.meaning,
        comment: params.comment,
        documentHash: params.documentHash,
        signatureHash,
        ipAddress: "10.24.8.14",
        signedAt: params.signedAt,
      },
    });
  }

  // =========================================================================
  // DOCUMENT 1: SOP-MFG-001 (v1.0 Effective, v1.1 IN_REVIEW with Parallel Review!)
  // =========================================================================
  const sop1V1Html = `<h1>1. Purpose &amp; Scope</h1>
<p>This Standard Operating Procedure (SOP) establishes the mandatory aseptic gowning and personnel entry requirements for Grade B / ISO Class 7 and Grade A / ISO Class 5 sterile filling suites at the North Plant manufacturing facility.</p>
<p>This procedure applies to all Manufacturing Operators, Quality Control Microbiology personnel, Validation Engineers, and Maintenance technicians entering classified aseptic core areas.</p>
<h1>2. Regulatory References</h1>
<ul>
<li>21 CFR Part 211 — Current Good Manufacturing Practice for Finished Pharmaceuticals</li>
<li>21 CFR Part 11 — Electronic Records; Electronic Signatures</li>
<li>FDA Guidance for Industry: Sterile Drug Products Produced by Aseptic Processing (2004)</li>
<li>EU GMP Annex 1 — Manufacture of Sterile Medicinal Products</li>
</ul>
<h1>3. Pre-Entry Personnel Requirements</h1>
<p>Personnel must remove all jewelry, watches, cosmetics, and personal mobile devices prior to entering the Grade C changing corridor. Hands and forearms shall be washed with antimicrobial chlorhexidine scrub for a minimum of 60 seconds.</p>
<p>Verify that the Grade C-to-B airlock pressure differential gauge reads at least 10 Pa positive pressure prior to opening the interlocked door.</p>
<h1>4. Aseptic Gowning Sequence</h1>
<ol>
<li>Don sterile inner nitrile gloves and sanitize with 70% sterile isopropyl alcohol (IPA) for a minimum contact time of 30 seconds.</li>
<li>Don sterile hood covering all hair and neck surfaces without touching the exterior sterile surface.</li>
<li>Don sterile one-piece coverall ensuring garment legs never contact the Grade B floor.</li>
<li>Don sterile overboots and sterile goggles, verifying zero exposed skin around the facial mask seal.</li>
<li>Sanitize gloved hands with sporicidal disinfectant allowing a 3-minute wet contact time prior to entering the Grade B corridor.</li>
</ol>
<h1>5. Environmental &amp; Personnel Monitoring</h1>
<p>Upon completing aseptic gowning, each operator shall perform five-finger glove dabs on TSA settle plates during initial qualification and annually thereafter. Any alert limit excursion (&gt; 1 CFU) requires immediate QA notification and deviation initiation per SOP-QA-014.</p>`;

  const sop1V11Html = `<h1>1. Purpose &amp; Scope</h1>
<p>This Standard Operating Procedure (SOP) establishes the mandatory aseptic gowning, personnel entry, and contamination control requirements for Grade B / ISO Class 7 and Grade A / ISO Class 5 sterile filling suites at the North Plant manufacturing facility.</p>
<p>This procedure applies to all Manufacturing Operators, Quality Control Microbiology personnel, Validation Engineers, and Maintenance technicians entering classified aseptic core areas under the site Contamination Control Strategy (CCS).</p>
<h1>2. Regulatory References</h1>
<ul>
<li>21 CFR Part 211 — Current Good Manufacturing Practice for Finished Pharmaceuticals</li>
<li>21 CFR Part 11 — Electronic Records; Electronic Signatures</li>
<li>FDA Guidance for Industry: Sterile Drug Products Produced by Aseptic Processing (2004)</li>
<li>EU GMP Annex 1 (2022 Revision) — Manufacture of Sterile Medicinal Products &amp; Contamination Control Strategy</li>
</ul>
<h1>3. Pre-Entry Personnel Requirements</h1>
<p>Personnel must remove all jewelry, watches, cosmetics, and personal mobile devices prior to entering the Grade C changing corridor. Hands and forearms shall be washed with antimicrobial chlorhexidine scrub for a minimum of 60 seconds and dried with HEPA-filtered air dryers.</p>
<p>Verify that the Grade C-to-B airlock pressure differential gauge reads at least 15 Pa positive pressure (updated from 10 Pa per CCS-2026-04) prior to opening the electronically interlocked door.</p>
<h1>4. Aseptic Gowning Sequence</h1>
<ol>
<li>Don sterile inner nitrile gloves and sanitize with 70% sterile isopropyl alcohol (IPA) for a minimum contact time of 45 seconds.</li>
<li>Don sterile hood covering all hair and neck surfaces without touching the exterior sterile surface.</li>
<li>Don sterile one-piece coverall ensuring garment legs never contact the Grade B floor, verified via full-length inspection mirror.</li>
<li>Don sterile overboots, sterile goggles, and sterile outer gloves, verifying zero exposed skin around the facial mask seal.</li>
<li>Sanitize gloved hands with qualified sporicidal disinfectant allowing a 5-minute wet contact time prior to entering the Grade B corridor.</li>
</ol>
<h1>5. Environmental &amp; Personnel Monitoring</h1>
<p>Upon completing aseptic gowning, each operator shall perform five-finger glove dabs and chest/forearm RODAC contact plates during initial qualification and semi-annually thereafter. Any Grade A/B action limit excursion (&gt; 1 CFU) requires immediate QA notification, operator requalification, and deviation initiation per SOP-QA-014.</p>`;

  const doc1 = await prisma.document.create({
    data: {
      docNumber: "SOP-MFG-001",
      title: "Aseptic Gowning & Cleanroom Entry Procedure (ISO Class 5 / Grade A)",
      docType: "SOP",
      department: "Sterile Manufacturing",
      status: "IN_REVIEW",
      currentVersionNumber: "1.1",
      ownerId: author.id,
      effectiveDate: new Date("2025-06-01T00:00:00Z"),
      nextReviewDate: new Date("2027-06-01T00:00:00Z"),
      reviewCycleMonths: 24,
      summary:
        "Revision 1.1 updates Grade C-to-B airlock pressure differential (10 Pa -> 15 Pa), sporicidal contact time (3 min -> 5 min), and EU GMP Annex 1 (2022) CCS alignment.",
    },
  });

  const doc1V1Hash = computeContentHash(sop1V1Html, "1.0");
  const doc1V1 = await prisma.documentVersion.create({
    data: {
      documentId: doc1.id,
      versionNumber: "1.0",
      majorVersion: 1,
      minorVersion: 0,
      status: "EFFECTIVE",
      contentHtml: sop1V1Html,
      contentText: htmlToStructuredText(sop1V1Html),
      contentHash: doc1V1Hash,
      changeSummary: "Initial GMP release for North Plant aseptic filling suites.",
      createdById: author.id,
      createdAt: new Date("2025-05-15T10:00:00Z"),
    },
  });

  await addSig({
    documentId: doc1.id,
    versionId: doc1V1.id,
    signer: author,
    meaning: "Authored & Submitted for Technical Review",
    comment: "Initial release aligned with FDA Aseptic Processing Guidance.",
    documentHash: doc1V1Hash,
    signedAt: new Date("2025-05-18T14:20:00Z"),
  });
  await addSig({
    documentId: doc1.id,
    versionId: doc1V1.id,
    signer: revMfg,
    meaning: "Reviewed – Technical & Manufacturing Accuracy",
    comment: "Gowning steps verified in Grade B airlock simulation.",
    documentHash: doc1V1Hash,
    signedAt: new Date("2025-05-22T09:30:00Z"),
  });
  await addSig({
    documentId: doc1.id,
    versionId: doc1V1.id,
    signer: approver,
    meaning: "Approved – Final QA Release for GMP Use",
    comment: "Approved for immediate GMP effectiveness on 2025-06-01.",
    documentHash: doc1V1Hash,
    signedAt: new Date("2025-05-28T16:45:00Z"),
  });

  const doc1V11Hash = computeContentHash(sop1V11Html, "1.1");
  const doc1V11 = await prisma.documentVersion.create({
    data: {
      documentId: doc1.id,
      versionNumber: "1.1",
      majorVersion: 1,
      minorVersion: 1,
      status: "IN_REVIEW",
      contentHtml: sop1V11Html,
      contentText: htmlToStructuredText(sop1V11Html),
      contentHash: doc1V11Hash,
      changeSummary:
        "CAPA-2026-018: Updated airlock differential to 15 Pa, sporicidal contact to 5 min, and semi-annual RODAC qualification per EU GMP Annex 1.",
      createdById: author.id,
      createdAt: new Date("2026-12-16T11:10:00Z"),
    },
  });

  await addSig({
    documentId: doc1.id,
    versionId: doc1V11.id,
    signer: author,
    meaning: "Authored & Submitted for Technical Review",
    comment: "Submitted v1.1 under Change Control CC-2026-041 for parallel cross-functional review.",
    documentHash: doc1V11Hash,
    signedAt: new Date("2026-12-16T15:00:00Z"),
  });

  const mfgReviewSig1 = await addSig({
    documentId: doc1.id,
    versionId: doc1V11.id,
    signer: revMfg,
    meaning: "Reviewed – Technical & Manufacturing Accuracy",
    comment: "Verified 15 Pa airlock alarm setpoints with Facilities Engineering. Approved.",
    documentHash: doc1V11Hash,
    signedAt: new Date("2026-12-18T10:25:00Z"),
  });

  // Active Parallel Approval Workflow on SOP-MFG-001 v1.1 (1 of 3 parallel reviewers approved, Final QA LOCKED)
  await prisma.approvalWorkflow.create({
    data: {
      documentId: doc1.id,
      versionId: doc1V11.id,
      status: "IN_PROGRESS",
      initiatedById: author.id,
      finalApproverId: approver.id,
      finalApprovalStatus: "LOCKED",
      dueDate: new Date("2026-12-28T17:00:00Z"),
      notes:
        "Parallel cross-functional review required by Manufacturing, Regulatory Affairs, and QC Microbiology prior to Final QA Approval.",
      tasks: {
        create: [
          {
            assigneeId: revMfg.id,
            stage: "PARALLEL_REVIEW",
            roleLabel: "Manufacturing Operations Review",
            status: "APPROVED",
            comment: "Verified 15 Pa airlock alarm setpoints with Facilities Engineering. Approved.",
            decidedAt: new Date("2026-12-18T10:25:00Z"),
            signatureId: mfgReviewSig1.id,
          },
          {
            assigneeId: revReg.id,
            stage: "PARALLEL_REVIEW",
            roleLabel: "Regulatory Affairs Review (FDA / EMA)",
            status: "PENDING",
            comment: "",
          },
          {
            assigneeId: revQc.id,
            stage: "PARALLEL_REVIEW",
            roleLabel: "QC Microbiology Review",
            status: "PENDING",
            comment: "",
          },
        ],
      },
    },
  });

  await prisma.documentComment.createMany({
    data: [
      {
        documentId: doc1.id,
        versionId: doc1V11.id,
        authorId: revMfg.id,
        sectionRef: "Section 3 — Pre-Entry Requirements",
        body: "Confirmed BMS differential pressure alarms are already calibrated for the 15 Pa threshold in Suite B-2.",
        resolved: true,
        createdAt: new Date("2026-12-18T10:20:00Z"),
      },
      {
        documentId: doc1.id,
        versionId: doc1V11.id,
        authorId: revReg.id,
        sectionRef: "Section 2 — Regulatory References",
        body: "Reviewing EU GMP Annex 1 (2022) clause 7.14 citation — will complete e-signature after checking CCS cross-reference.",
        resolved: false,
        createdAt: new Date("2026-12-18T16:40:00Z"),
      },
    ],
  });

  // =========================================================================
  // DOCUMENT 2: BMR-PRD-204 (v1.0 Effective, v2.0 PENDING_FINAL_APPROVAL!)
  // =========================================================================
  const bmrV1Html = `<h1>1. Product Identification</h1>
<p>Product Name: Cefazolin for Injection, USP 1g/vial (Lyophilized Sterile Powder). Batch Size: 15,000 vials (Type I borosilicate 20 mL glass vials).</p>
<h1>2. Critical Process Parameters (CPP)</h1>
<ul>
<li>Compounding Tank Temperature: 18.0°C to 24.0°C under nitrogen blanket.</li>
<li>Sterilizing Filtration: Dual redundant 0.22 µm PVDF membrane filters; pre-use and post-use bubble point integrity test &ge; 50 psi.</li>
<li>Lyophilization Primary Drying Shelf Temp: -20°C at 120 mTorr for 28 hours.</li>
</ul>
<h1>3. In-Process Controls &amp; Yield Reconciliation</h1>
<p>Fill weight checks every 30 minutes (Target: 3.15 g ± 2.0%). Final reconciled vial yield must fall within 97.0% – 100.0% of theoretical bulk volume.</p>`;

  const bmrV2Html = `<h1>1. Product Identification</h1>
<p>Product Name: Cefazolin for Injection, USP 1g/vial (Lyophilized Sterile Powder). Batch Size: 20,000 vials (Type I borosilicate 20 mL glass vials — scaled up per PV-2026-09).</p>
<h1>2. Critical Process Parameters (CPP)</h1>
<ul>
<li>Compounding Tank Temperature: 18.0°C to 22.0°C under continuous filtered nitrogen overlay (O2 &lt; 2.0%).</li>
<li>Sterilizing Filtration: Dual redundant 0.22 µm PVDF membrane filters; pre-use (PUPSIT) and post-use bubble point integrity test &ge; 52 psi.</li>
<li>Lyophilization Primary Drying Shelf Temp: -18°C at 100 mTorr for 30 hours with Pirani-to-capacitance manometer endpoint confirmation.</li>
</ul>
<h1>3. In-Process Controls &amp; Yield Reconciliation</h1>
<p>Automated 100% check-weighing enabled on Line 2 (Target: 3.15 g ± 1.5%). Final reconciled vial yield must fall within 97.5% – 100.0% of theoretical bulk volume. All electronic batch exceptions require QA Disposition sign-off under 21 CFR Part 11.</p>`;

  const doc2 = await prisma.document.create({
    data: {
      docNumber: "BMR-PRD-204",
      title: "Master Batch Manufacturing Record: Lyophilized Cefazolin Injection 1g",
      docType: "BATCH_RECORD",
      department: "Sterile Manufacturing",
      status: "PENDING_FINAL_APPROVAL",
      currentVersionNumber: "2.0",
      ownerId: author.id,
      effectiveDate: new Date("2025-09-01T00:00:00Z"),
      nextReviewDate: new Date("2027-09-01T00:00:00Z"),
      reviewCycleMonths: 24,
      summary:
        "Batch scale-up to 20,000 vials with PUPSIT filtration verification and Pirani lyophilization endpoint control. All 3 parallel reviewers have signed; ready for Final QA Release.",
    },
  });

  const doc2V1Hash = computeContentHash(bmrV1Html, "1.0");
  await prisma.documentVersion.create({
    data: {
      documentId: doc2.id,
      versionNumber: "1.0",
      majorVersion: 1,
      minorVersion: 0,
      status: "EFFECTIVE",
      contentHtml: bmrV1Html,
      contentText: htmlToStructuredText(bmrV1Html),
      contentHash: doc2V1Hash,
      changeSummary: "Initial commercial batch record release (15,000 vial scale).",
      createdById: author.id,
      createdAt: new Date("2025-08-12T09:00:00Z"),
    },
  });

  const doc2V2Hash = computeContentHash(bmrV2Html, "2.0");
  const doc2V2 = await prisma.documentVersion.create({
    data: {
      documentId: doc2.id,
      versionNumber: "2.0",
      majorVersion: 2,
      minorVersion: 0,
      status: "PENDING_FINAL_APPROVAL",
      contentHtml: bmrV2Html,
      contentText: htmlToStructuredText(bmrV2Html),
      contentHash: doc2V2Hash,
      changeSummary: "Scale-up to 20,000 vials, PUPSIT filter integrity, and 100% IPC check-weighing.",
      createdById: author.id,
      createdAt: new Date("2026-12-14T10:30:00Z"),
    },
  });

  await addSig({
    documentId: doc2.id,
    versionId: doc2V2.id,
    signer: author,
    meaning: "Authored & Submitted for Technical Review",
    comment: "Updated CPP limits per PQ report PV-2026-09.",
    documentHash: doc2V2Hash,
    signedAt: new Date("2026-12-14T11:00:00Z"),
  });
  const bmrSig1 = await addSig({
    documentId: doc2.id,
    versionId: doc2V2.id,
    signer: revMfg,
    meaning: "Reviewed – Technical & Manufacturing Accuracy",
    comment: "Line 2 check-weigher tolerance verified.",
    documentHash: doc2V2Hash,
    signedAt: new Date("2026-12-15T14:15:00Z"),
  });
  const bmrSig2 = await addSig({
    documentId: doc2.id,
    versionId: doc2V2.id,
    signer: revReg,
    meaning: "Reviewed – Regulatory & 21 CFR Part 11 Compliance",
    comment: "PUPSIT and scale-up parameters align with FDA PAS filing.",
    documentHash: doc2V2Hash,
    signedAt: new Date("2026-12-16T16:40:00Z"),
  });
  const bmrSig3 = await addSig({
    documentId: doc2.id,
    versionId: doc2V2.id,
    signer: revQc,
    meaning: "Reviewed – Quality Control Verification",
    comment: "Sterility and yield reconciliation tolerances approved.",
    documentHash: doc2V2Hash,
    signedAt: new Date("2026-12-17T09:50:00Z"),
  });

  await prisma.approvalWorkflow.create({
    data: {
      documentId: doc2.id,
      versionId: doc2V2.id,
      status: "READY_FOR_FINAL_APPROVAL",
      initiatedById: author.id,
      finalApproverId: approver.id,
      finalApprovalStatus: "PENDING",
      dueDate: new Date("2026-12-23T17:00:00Z"),
      notes: "All 3 parallel reviewers approved. Unlocked for Final QA Approval e-signature.",
      tasks: {
        create: [
          {
            assigneeId: revMfg.id,
            stage: "PARALLEL_REVIEW",
            roleLabel: "Manufacturing Operations Review",
            status: "APPROVED",
            comment: "Line 2 check-weigher tolerance verified.",
            decidedAt: new Date("2026-12-15T14:15:00Z"),
            signatureId: bmrSig1.id,
          },
          {
            assigneeId: revReg.id,
            stage: "PARALLEL_REVIEW",
            roleLabel: "Regulatory Affairs Review",
            status: "APPROVED",
            comment: "PUPSIT and scale-up parameters align with FDA PAS filing.",
            decidedAt: new Date("2026-12-16T16:40:00Z"),
            signatureId: bmrSig2.id,
          },
          {
            assigneeId: revQc.id,
            stage: "PARALLEL_REVIEW",
            roleLabel: "QC Microbiology Review",
            status: "APPROVED",
            comment: "Sterility and yield reconciliation tolerances approved.",
            decidedAt: new Date("2026-12-17T09:50:00Z"),
            signatureId: bmrSig3.id,
          },
        ],
      },
    },
  });

  // =========================================================================
  // DOCUMENT 3: WI-QC-009 (DRAFT — editable right away!)
  // =========================================================================
  const wiV01Html = `<h1>1. Objective</h1>
<p>This Work Instruction details the execution of Bacterial Endotoxin Testing (BET) on Water for Injection (WFI) loop samples using the USP &lt;85&gt; Kinetic Chromogenic LAL method.</p>
<h1>2. Equipment &amp; Reagents</h1>
<ul>
<li>Endosafe Nexgen-PTS / BioTek ELx808 Kinetic Microplate Reader (21 CFR Part 11 compliant software)</li>
<li>Pyrogen-free 96-well microplates and certified endotoxin-free pipette tips</li>
<li>Control Standard Endotoxin (CSE) and LAL Reagent Water (LRW)</li>
</ul>
<h1>3. Acceptance Criteria</h1>
<p>WFI specification limit: &lt; 0.25 EU/mL. Standard curve linearity |r| &ge; 0.980. Positive Product Control (PPC) spike recovery must be between 50% and 200%.</p>`;

  const wiV02Html = `<h1>1. Objective</h1>
<p>This Work Instruction details the execution of Bacterial Endotoxin Testing (BET) on Water for Injection (WFI) distribution loop samples using the USP &lt;85&gt; and Ph. Eur. 2.6.14 Kinetic Chromogenic LAL method.</p>
<h1>2. Equipment &amp; Reagents</h1>
<ul>
<li>BioTek Synergy H1 Kinetic Microplate Reader running Gen5 Secure (21 CFR Part 11 validated)</li>
<li>Certified pyrogen-free 96-well microplates (&lt; 0.005 EU/mL) and sterile barrier pipette tips</li>
<li>Control Standard Endotoxin (CSE) with Certificate of Analysis linked to RSE lot, and LAL Reagent Water (LRW)</li>
</ul>
<h1>3. Acceptance Criteria &amp; Data Integrity</h1>
<p>WFI specification limit: &lt; 0.25 EU/mL (Alert limit: 0.10 EU/mL). Standard curve linearity |r| &ge; 0.980. Positive Product Control (PPC) spike recovery must be between 50% and 200%. Raw absorbance files must be archived directly to the validated LIMS server with audit trail review prior to QC release.</p>`;

  const doc3 = await prisma.document.create({
    data: {
      docNumber: "WI-QC-009",
      title: "Bacterial Endotoxin Testing (LAL Kinetic Chromogenic Method) for WFI",
      docType: "WORK_INSTRUCTION",
      department: "Quality Control",
      status: "DRAFT",
      currentVersionNumber: "0.2",
      ownerId: author.id,
      reviewCycleMonths: 24,
      summary:
        "Draft work instruction updating microplate reader hardware to BioTek Synergy H1 and adding ALCOA+ raw data integrity controls.",
    },
  });

  await prisma.documentVersion.create({
    data: {
      documentId: doc3.id,
      versionNumber: "0.1",
      majorVersion: 0,
      minorVersion: 1,
      status: "DRAFT",
      contentHtml: wiV01Html,
      contentText: htmlToStructuredText(wiV01Html),
      contentHash: computeContentHash(wiV01Html, "0.1"),
      changeSummary: "Initial draft creation.",
      createdById: author.id,
      createdAt: new Date("2026-12-10T13:00:00Z"),
    },
  });

  await prisma.documentVersion.create({
    data: {
      documentId: doc3.id,
      versionNumber: "0.2",
      majorVersion: 0,
      minorVersion: 2,
      status: "DRAFT",
      contentHtml: wiV02Html,
      contentText: htmlToStructuredText(wiV02Html),
      contentHash: computeContentHash(wiV02Html, "0.2"),
      changeSummary: "Updated microplate reader model, added Ph. Eur. 2.6.14 and ALCOA+ data integrity checks.",
      createdById: author.id,
      createdAt: new Date("2026-12-17T15:20:00Z"),
    },
  });

  // =========================================================================
  // DOCUMENT 4: SOP-QA-014 (v1.0 SUPERSEDED, v2.0 EFFECTIVE)
  // =========================================================================
  const qaV1Html = `<h1>1. Purpose</h1>
<p>Define the quality system process for logging, investigating, and closing GMP manufacturing deviations and CAPAs.</p>
<h1>2. Classification &amp; Timelines</h1>
<ul>
<li>Critical Deviation: Immediate QA escalation; investigation closure within 30 calendar days.</li>
<li>Major Deviation: QA notification within 24 hours; closure within 30 calendar days.</li>
<li>Minor Deviation: Closure within 45 calendar days.</li>
</ul>`;

  const qaV2Html = `<h1>1. Purpose</h1>
<p>Define the risk-based Quality Management System (QMS) process for logging, conducting Root Cause Analysis (RCA), and closing GMP deviations and Corrective and Preventive Actions (CAPA) in alignment with ICH Q9 and 21 CFR 211.192.</p>
<h1>2. Classification &amp; Timelines</h1>
<ul>
<li>Critical Deviation: Immediate QA VP escalation (&le; 4 hours); impact assessment within 48 hours; investigation closure within 20 business days.</li>
<li>Major Deviation: QA notification within 24 hours; investigation closure within 30 calendar days.</li>
<li>Minor Deviation: Trending evaluation and closure within 30 calendar days.</li>
</ul>
<h1>3. Effectiveness Verification</h1>
<p>All CAPAs linked to Critical or Major deviations require documented Effectiveness Verification (EV) within 90 days of CAPA implementation before final QA closure.</p>`;

  const doc4 = await prisma.document.create({
    data: {
      docNumber: "SOP-QA-014",
      title: "Deviation Management, Root Cause Analysis & CAPA Governance",
      docType: "SOP",
      department: "Quality Assurance",
      status: "EFFECTIVE",
      currentVersionNumber: "2.0",
      ownerId: approver.id,
      effectiveDate: new Date("2026-07-01T00:00:00Z"),
      nextReviewDate: new Date("2028-07-01T00:00:00Z"),
      reviewCycleMonths: 24,
      summary: "Effective QMS SOP governing GMP deviations, ICH Q9 risk assessment, and 90-day CAPA effectiveness checks.",
    },
  });

  await prisma.documentVersion.create({
    data: {
      documentId: doc4.id,
      versionNumber: "1.0",
      majorVersion: 1,
      minorVersion: 0,
      status: "SUPERSEDED",
      contentHtml: qaV1Html,
      contentText: htmlToStructuredText(qaV1Html),
      contentHash: computeContentHash(qaV1Html, "1.0"),
      changeSummary: "Initial QMS release.",
      createdById: approver.id,
      createdAt: new Date("2024-06-15T10:00:00Z"),
    },
  });

  const doc4V2Hash = computeContentHash(qaV2Html, "2.0");
  const doc4V2 = await prisma.documentVersion.create({
    data: {
      documentId: doc4.id,
      versionNumber: "2.0",
      majorVersion: 2,
      minorVersion: 0,
      status: "EFFECTIVE",
      contentHtml: qaV2Html,
      contentText: htmlToStructuredText(qaV2Html),
      contentHash: doc4V2Hash,
      changeSummary: "Added ICH Q9 risk classification, 4-hour critical escalation, and mandatory 90-day CAPA Effectiveness Verification.",
      createdById: approver.id,
      createdAt: new Date("2026-06-10T10:00:00Z"),
    },
  });

  await addSig({
    documentId: doc4.id,
    versionId: doc4V2.id,
    signer: revReg,
    meaning: "Reviewed – Regulatory & 21 CFR Part 11 Compliance",
    comment: "Verified alignment with 21 CFR 211.192 and ICH Q9(R1).",
    documentHash: doc4V2Hash,
    signedAt: new Date("2026-06-20T11:30:00Z"),
  });
  await addSig({
    documentId: doc4.id,
    versionId: doc4V2.id,
    signer: approver,
    meaning: "Approved – Final QA Release for GMP Use",
    comment: "Supersedes v1.0 effective 2026-07-01.",
    documentHash: doc4V2Hash,
    signedAt: new Date("2026-06-25T15:00:00Z"),
  });

  // =========================================================================
  // DOCUMENT 5: VAL-CSV-003 (EFFECTIVE — Periodic Review Upcoming!)
  // =========================================================================
  const valV1Html = `<h1>1. Validation Scope</h1>
<p>This Computer System Validation (CSV) Protocol establishes Installation Qualification (IQ), Operational Qualification (OQ), and Performance Qualification (PQ) verification criteria for the ValiDocs eDMS production environment in accordance with GAMP 5 (2nd Edition) and 21 CFR Part 11.</p>
<h1>2. Part 11 Critical Control Verification Matrix</h1>
<ul>
<li>§11.10(e) — Computer-generated, time-stamped, hash-chained audit trails preventing modification or deletion of records.</li>
<li>§11.10(g) — Role-Based Access Control (RBAC) restricting document authoring, parallel review, final QA approval, and system administration.</li>
<li>§11.50 &amp; §11.200 — Electronic signatures requiring credential re-authentication, printed name, UTC timestamp, and explicit signature meaning.</li>
<li>§11.70 — Cryptographic binding (SHA-256) linking each electronic signature to its exact document version hash.</li>
</ul>`;

  const doc5 = await prisma.document.create({
    data: {
      docNumber: "VAL-CSV-003",
      title: "21 CFR Part 11 Computer System Validation Protocol — eDMS Production",
      docType: "VALIDATION_PROTOCOL",
      department: "Validation & CSV",
      status: "EFFECTIVE",
      currentVersionNumber: "1.0",
      ownerId: admin.id,
      effectiveDate: new Date("2025-01-15T00:00:00Z"),
      nextReviewDate: new Date("2027-01-15T00:00:00Z"),
      reviewCycleMonths: 24,
      summary: "GAMP 5 & 21 CFR Part 11 validation protocol for ValiDocs eDMS. Upcoming periodic review due Jan 2027.",
    },
  });

  const doc5V1Hash = computeContentHash(valV1Html, "1.0");
  const doc5V1 = await prisma.documentVersion.create({
    data: {
      documentId: doc5.id,
      versionNumber: "1.0",
      majorVersion: 1,
      minorVersion: 0,
      status: "EFFECTIVE",
      contentHtml: valV1Html,
      contentText: htmlToStructuredText(valV1Html),
      contentHash: doc5V1Hash,
      changeSummary: "Initial validated release of eDMS CSV protocol.",
      createdById: admin.id,
      createdAt: new Date("2025-01-05T09:00:00Z"),
    },
  });

  await addSig({
    documentId: doc5.id,
    versionId: doc5V1.id,
    signer: admin,
    meaning: "Authored & Submitted for Technical Review",
    comment: "CSV test scripts verified against GAMP 5 Category 4 criteria.",
    documentHash: doc5V1Hash,
    signedAt: new Date("2025-01-08T10:15:00Z"),
  });
  await addSig({
    documentId: doc5.id,
    versionId: doc5V1.id,
    signer: approver,
    meaning: "Approved – Final QA Release for GMP Use",
    comment: "Validated state approved for GMP production release.",
    documentHash: doc5V1Hash,
    signedAt: new Date("2025-01-12T16:00:00Z"),
  });

  // =========================================================================
  // IMMUTABLE HASH-CHAINED AUDIT TRAIL ENTRIES
  // =========================================================================
  await addAudit({
    timestamp: new Date("2026-12-10T13:00:00Z"),
    actor: author,
    category: "DOCUMENT",
    action: "DOCUMENT_CREATED",
    documentId: doc3.id,
    entityRef: "WI-QC-009 v0.1",
    fieldChanged: "status",
    oldValue: "",
    newValue: "DRAFT",
    reason: "Initiated new WFI Endotoxin Testing work instruction.",
  });

  await addAudit({
    timestamp: new Date("2026-12-14T10:30:00Z"),
    actor: author,
    category: "VERSION",
    action: "REVISION_CREATED",
    documentId: doc2.id,
    entityRef: "BMR-PRD-204 v2.0",
    fieldChanged: "versionNumber",
    oldValue: "1.0",
    newValue: "2.0",
    reason: "Batch scale-up to 20,000 vials under PV-2026-09.",
  });

  await addAudit({
    timestamp: new Date("2026-12-14T11:00:00Z"),
    actor: author,
    category: "WORKFLOW",
    action: "PARALLEL_WORKFLOW_STARTED",
    documentId: doc2.id,
    entityRef: "BMR-PRD-204 v2.0",
    fieldChanged: "status",
    oldValue: "DRAFT",
    newValue: "IN_REVIEW",
    reason: "Routed to 3 parallel reviewers (Manufacturing, Regulatory, QC) prior to Final QA Approval.",
  });

  await addAudit({
    timestamp: new Date("2026-12-15T14:15:00Z"),
    actor: revMfg,
    category: "ESIGNATURE",
    action: "PARALLEL_REVIEW_SIGNED",
    documentId: doc2.id,
    entityRef: "BMR-PRD-204 v2.0",
    fieldChanged: "taskStatus",
    oldValue: "PENDING",
    newValue: "APPROVED",
    reason: "Reviewed – Technical & Manufacturing Accuracy | Line 2 check-weigher tolerance verified.",
  });

  await addAudit({
    timestamp: new Date("2026-12-16T11:10:00Z"),
    actor: author,
    category: "VERSION",
    action: "REVISION_CREATED",
    documentId: doc1.id,
    entityRef: "SOP-MFG-001 v1.1",
    fieldChanged: "versionNumber",
    oldValue: "1.0",
    newValue: "1.1",
    reason: "CAPA-2026-018: Updated airlock differential to 15 Pa and sporicidal contact to 5 min.",
  });

  await addAudit({
    timestamp: new Date("2026-12-16T15:00:00Z"),
    actor: author,
    category: "WORKFLOW",
    action: "PARALLEL_WORKFLOW_STARTED",
    documentId: doc1.id,
    entityRef: "SOP-MFG-001 v1.1",
    fieldChanged: "status",
    oldValue: "DRAFT",
    newValue: "IN_REVIEW",
    reason: "Submitted v1.1 under Change Control CC-2026-041 for 3-way parallel review.",
  });

  await addAudit({
    timestamp: new Date("2026-12-16T16:40:00Z"),
    actor: revReg,
    category: "ESIGNATURE",
    action: "PARALLEL_REVIEW_SIGNED",
    documentId: doc2.id,
    entityRef: "BMR-PRD-204 v2.0",
    fieldChanged: "taskStatus",
    oldValue: "PENDING",
    newValue: "APPROVED",
    reason: "Reviewed – Regulatory & 21 CFR Part 11 Compliance | Aligned with FDA PAS filing.",
  });

  await addAudit({
    timestamp: new Date("2026-12-17T09:50:00Z"),
    actor: revQc,
    category: "ESIGNATURE",
    action: "PARALLEL_REVIEW_SIGNED",
    documentId: doc2.id,
    entityRef: "BMR-PRD-204 v2.0",
    fieldChanged: "status",
    oldValue: "IN_REVIEW",
    newValue: "PENDING_FINAL_APPROVAL",
    reason: "All 3 parallel reviewers approved; Final QA Approval gate unlocked.",
  });

  await addAudit({
    timestamp: new Date("2026-12-17T15:20:00Z"),
    actor: author,
    category: "VERSION",
    action: "DOCUMENT_CHECKIN",
    documentId: doc3.id,
    entityRef: "WI-QC-009 v0.2",
    fieldChanged: "versionNumber",
    oldValue: "0.1",
    newValue: "0.2",
    reason: "Updated microplate reader model and ALCOA+ raw data integrity controls.",
  });

  await addAudit({
    timestamp: new Date("2026-12-18T10:25:00Z"),
    actor: revMfg,
    category: "ESIGNATURE",
    action: "PARALLEL_REVIEW_SIGNED",
    documentId: doc1.id,
    entityRef: "SOP-MFG-001 v1.1",
    fieldChanged: "taskStatus",
    oldValue: "PENDING",
    newValue: "APPROVED",
    reason: "Verified 15 Pa airlock alarm setpoints with Facilities Engineering.",
  });

  await addAudit({
    timestamp: new Date("2026-12-19T08:15:00Z"),
    actor: admin,
    category: "SECURITY",
    action: "AUDIT_INTEGRITY_VERIFIED",
    entityRef: "SYSTEM_AUDIT_CHAIN",
    fieldChanged: "chainIntegrity",
    oldValue: "",
    newValue: "VALID_SHA256_CHAIN",
    reason: "Routine daily 21 CFR Part 11 audit trail hash-chain verification passed.",
  });

  console.log("Seed complete! 6 users, 5 pharma controlled documents, parallel workflows, signatures, and hash-chained audit logs created.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
