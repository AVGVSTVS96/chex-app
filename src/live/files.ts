import type { ReplyFile } from "./tasks";

const KINDS = new Map([
  ["text/markdown", "Markdown"],
  ["text/plain", "Text"],
  ["text/html", "Web page"],
  ["text/csv", "Spreadsheet"],
  ["application/pdf", "PDF"],
  ["application/json", "JSON"],
  ["application/zip", "Archive"],
  ["image", "Image"],
  ["video", "Video"],
  ["audio", "Audio"],
  ["text", "Text"],
]);

export type Pictured = "image" | "page" | "glyph";

export const picturedAs = ({ mimeType }: ReplyFile): Pictured => {
  if (mimeType.startsWith("image/")) {
    return "image";
  }

  return mimeType.startsWith("text/") || mimeType === "application/pdf" ? "page" : "glyph";
};

const sizeOf = (bytes: number) => {
  if (bytes < 1000) {
    return `${bytes} B`;
  }

  if (bytes < 1_000_000) {
    return `${Math.round(bytes / 1000)} KB`;
  }

  return `${(bytes / 1_000_000).toFixed(1)} MB`;
};

export const factsOf = ({ mimeType, size }: ReplyFile) => {
  const kind = KINDS.get(mimeType) ?? KINDS.get(mimeType.split("/")[0] ?? "") ?? "File";

  return `${kind}, ${sizeOf(size)}`;
};
