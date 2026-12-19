import { diffLines, diffWords } from "diff";

export interface WordDiffToken {
  value: string;
  added?: boolean;
  removed?: boolean;
}

export interface LineDiffRow {
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftText: string;
  rightText: string;
  type: "unchanged" | "added" | "removed" | "modified";
}

export interface DiffResult {
  wordTokens: WordDiffToken[];
  sideBySideRows: LineDiffRow[];
  stats: {
    addedWords: number;
    removedWords: number;
    unchangedWords: number;
    percentChanged: number;
    totalChanges: number;
  };
}

export function htmlToStructuredText(html: string): string {
  return html
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr|blockquote)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l, idx, arr) => !(l === "" && arr[idx - 1] === ""))
    .join("\n")
    .trim();
}

export function compareDocumentTexts(oldText: string, newText: string): DiffResult {
  const wordDiff = diffWords(oldText, newText);
  let addedWords = 0;
  let removedWords = 0;
  let unchangedWords = 0;
  let totalChanges = 0;

  const wordTokens: WordDiffToken[] = wordDiff.map((part) => {
    const count = part.value.trim() ? part.value.trim().split(/\s+/).length : 0;
    if (part.added) {
      addedWords += count;
      if (count > 0) totalChanges += 1;
    } else if (part.removed) {
      removedWords += count;
      if (count > 0) totalChanges += 1;
    } else {
      unchangedWords += count;
    }
    return {
      value: part.value,
      added: part.added,
      removed: part.removed,
    };
  });

  const denom = unchangedWords + addedWords + removedWords;
  const percentChanged =
    denom === 0 ? 0 : Math.round(((addedWords + removedWords) / denom) * 100);

  const lineDiff = diffLines(oldText, newText);
  const sideBySideRows: LineDiffRow[] = [];
  let leftNum = 1;
  let rightNum = 1;

  for (let i = 0; i < lineDiff.length; i++) {
    const part = lineDiff[i];
    const lines = part.value.replace(/\n$/, "").split("\n");

    if (part.removed && lineDiff[i + 1]?.added) {
      const nextLines = lineDiff[i + 1].value.replace(/\n$/, "").split("\n");
      const maxLen = Math.max(lines.length, nextLines.length);
      for (let j = 0; j < maxLen; j++) {
        const hasLeft = j < lines.length;
        const hasRight = j < nextLines.length;
        sideBySideRows.push({
          leftLineNumber: hasLeft ? leftNum++ : null,
          rightLineNumber: hasRight ? rightNum++ : null,
          leftText: hasLeft ? lines[j] : "",
          rightText: hasRight ? nextLines[j] : "",
          type: hasLeft && hasRight ? "modified" : hasLeft ? "removed" : "added",
        });
      }
      i++; // skip paired added part
    } else if (part.removed) {
      for (const line of lines) {
        sideBySideRows.push({
          leftLineNumber: leftNum++,
          rightLineNumber: null,
          leftText: line,
          rightText: "",
          type: "removed",
        });
      }
    } else if (part.added) {
      for (const line of lines) {
        sideBySideRows.push({
          leftLineNumber: null,
          rightLineNumber: rightNum++,
          leftText: "",
          rightText: line,
          type: "added",
        });
      }
    } else {
      for (const line of lines) {
        sideBySideRows.push({
          leftLineNumber: leftNum++,
          rightLineNumber: rightNum++,
          leftText: line,
          rightText: line,
          type: "unchanged",
        });
      }
    }
  }

  return {
    wordTokens,
    sideBySideRows,
    stats: {
      addedWords,
      removedWords,
      unchangedWords,
      percentChanged,
      totalChanges,
    },
  };
}
