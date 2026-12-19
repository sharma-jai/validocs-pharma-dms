import mammoth from "mammoth";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { DOC_TYPE_LABELS, STATUS_META } from "./constants";

export async function parseDocxBufferToHtml(buffer: Buffer): Promise<{
  html: string;
  warnings: string[];
}> {
  const result = await mammoth.convertToHtml({ buffer });
  return {
    html: result.value || "<p></p>",
    warnings: result.messages.map((m) => m.message),
  };
}

interface ExportDocInput {
  docNumber: string;
  title: string;
  docType: string;
  department: string;
  versionNumber: string;
  status: string;
  effectiveDate: Date | null;
  nextReviewDate: Date | null;
  ownerName: string;
  contentHtml: string;
  contentHash: string;
  signatures: Array<{
    signerFullName: string;
    signerTitle: string;
    meaning: string;
    signedAt: Date;
    signatureHash: string;
  }>;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function htmlToDocxParagraphs(html: string): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  const blockRegex = /<(h1|h2|h3|p|li|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const inner = match[2];
    const cleanText = decodeEntities(inner.replace(/<[^>]+>/g, "")).trim();
    if (!cleanText) continue;

    if (tag === "h1") {
      paragraphs.push(
        new Paragraph({
          text: cleanText,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 280, after: 120 },
        })
      );
    } else if (tag === "h2") {
      paragraphs.push(
        new Paragraph({
          text: cleanText,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 220, after: 100 },
        })
      );
    } else if (tag === "h3") {
      paragraphs.push(
        new Paragraph({
          text: cleanText,
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 160, after: 80 },
        })
      );
    } else if (tag === "li") {
      paragraphs.push(
        new Paragraph({
          text: cleanText,
          bullet: { level: 0 },
          spacing: { after: 60 },
        })
      );
    } else {
      const hasStrong = /<(strong|b)>/i.test(inner);
      paragraphs.push(
        new Paragraph({
          children: [
            new TextRun({
              text: cleanText,
              bold: hasStrong && !inner.replace(/<(strong|b)>[\s\S]*?<\/(strong|b)>/gi, "").replace(/<[^>]+>/g, "").trim(),
              size: 22,
            }),
          ],
          spacing: { after: 120 },
        })
      );
    }
  }

  if (paragraphs.length === 0) {
    const fallback = decodeEntities(html.replace(/<[^>]+>/g, "")).trim();
    paragraphs.push(
      new Paragraph({
        text: fallback || "Controlled document content.",
        spacing: { after: 120 },
      })
    );
  }

  return paragraphs;
}

export async function generateControlledDocx(input: ExportDocInput): Promise<Buffer> {
  const statusInfo = STATUS_META[input.status] ?? {
    label: input.status,
    watermark: input.status,
  };
  const docTypeLabel = DOC_TYPE_LABELS[input.docType] ?? input.docType;

  const metaCell = (label: string, value: string) =>
    new TableCell({
      width: { size: 50, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
        left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
        right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
      },
      margins: { top: 80, bottom: 80, left: 120, right: 120 },
      children: [
        new Paragraph({
          children: [
            new TextRun({ text: `${label}: `, bold: true, size: 18, color: "334155" }),
            new TextRun({ text: value, size: 18, color: "0F172A" }),
          ],
        }),
      ],
    });

  const metadataTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          metaCell("Document Number", input.docNumber),
          metaCell("Version", `v${input.versionNumber}`),
        ],
      }),
      new TableRow({
        children: [
          metaCell("Document Type", docTypeLabel),
          metaCell("Lifecycle Status", statusInfo.label),
        ],
      }),
      new TableRow({
        children: [
          metaCell("Department", input.department),
          metaCell("Document Owner", input.ownerName),
        ],
      }),
      new TableRow({
        children: [
          metaCell(
            "Effective Date",
            input.effectiveDate ? input.effectiveDate.toISOString().split("T")[0] : "Pending Release"
          ),
          metaCell(
            "Next Periodic Review",
            input.nextReviewDate ? input.nextReviewDate.toISOString().split("T")[0] : "TBD"
          ),
        ],
      }),
    ],
  });

  const bodyParagraphs = htmlToDocxParagraphs(input.contentHtml);

  const signatureRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: ["Signer Name & Title", "Meaning of Signature", "UTC Timestamp", "Verification Hash"].map(
        (headerText) =>
          new TableCell({
            shading: { type: ShadingType.SOLID, color: "0A2540" },
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: headerText, bold: true, color: "FFFFFF", size: 18 })],
              }),
            ],
          })
      ),
    }),
  ];

  if (input.signatures.length === 0) {
    signatureRows.push(
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 4,
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: "No electronic signatures recorded for this version yet.",
                    italics: true,
                    color: "64748B",
                    size: 18,
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  } else {
    for (const sig of input.signatures) {
      signatureRows.push(
        new TableRow({
          children: [
            new TableCell({
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: sig.signerFullName, bold: true, size: 18 }),
                    new TextRun({ text: `\n${sig.signerTitle}`, size: 16, color: "475569" }),
                  ],
                }),
              ],
            }),
            new TableCell({
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [new Paragraph({ children: [new TextRun({ text: sig.meaning, size: 18 })] })],
            }),
            new TableCell({
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: sig.signedAt.toISOString(), size: 16 })],
                }),
              ],
            }),
            new TableCell({
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `${sig.signatureHash.slice(0, 16)}...`,
                      font: "Courier New",
                      size: 16,
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );
    }
  }

  const doc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `ValiDocs eDMS  |  ${input.docNumber}  |  v${input.versionNumber}  |  ${statusInfo.watermark}`,
                    size: 16,
                    color: "475569",
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `21 CFR Part 11 Controlled Export  •  SHA-256: ${input.contentHash.slice(0, 24)}  •  Printed copies are uncontrolled unless verified in ValiDocs eDMS`,
                    size: 15,
                    color: "64748B",
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: "VALIDOCS PHARMA MANUFACTURING — CONTROLLED GxP DOCUMENT",
                bold: true,
                size: 18,
                color: "0956A6",
              }),
            ],
            spacing: { after: 80 },
          }),
          new Paragraph({
            text: input.title,
            heading: HeadingLevel.TITLE,
            spacing: { after: 200 },
          }),
          metadataTable,
          new Paragraph({ text: "", spacing: { after: 200 } }),
          ...bodyParagraphs,
          new Paragraph({ text: "", spacing: { before: 300, after: 120 } }),
          new Paragraph({
            text: "21 CFR Part 11 Electronic Signature Manifestation Record",
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 120 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: signatureRows,
          }),
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
