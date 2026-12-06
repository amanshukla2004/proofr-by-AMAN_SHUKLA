// Read the text out of a PDF in the browser (no parsing here; the AI does that on the server).
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function pdfToText(file: File): Promise<string> {
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  const urls = new Set<string>();
  for (let i = 1; i <= Math.min(doc.numPages, 6); i++) {
    const page = await doc.getPage(i);
    const [content, annots] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
    let line = "";
    const lines: string[] = [];
    for (const item of content.items as { str?: string; hasEOL?: boolean }[]) {
      line += item.str ?? "";
      if (item.hasEOL) { lines.push(line.trim()); line = ""; }
    }
    if (line.trim()) lines.push(line.trim());
    pages.push(lines.filter(Boolean).join("\n"));

    for (const a of annots as { subtype?: string; url?: string }[]) {
      if (a.subtype === "Link" && typeof a.url === "string" && /^(https?:\/\/|mailto:)/i.test(a.url)) {
        urls.add(a.url.trim());
      }
    }
  }
  const body = pages.join("\n\n").replace(/[ \t]+/g, " ").trim();
  if (!urls.size) return body;
  return `${body}\n\nLINKS IN PDF:\n${[...urls].join("\n")}`;
}
