import type { Sheet } from "../../lib/builder/sheet";

/** Saves a file made in the browser. */
export function downloadFile(content: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The PDF code only loads for the first download. */
export async function downloadPdf(sheet: Sheet) {
  const { createPdf, pdfFileName } = await import("../../lib/builder/pdf");
  downloadFile(await createPdf(sheet), "application/pdf", pdfFileName(sheet));
}
