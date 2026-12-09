// pdf.js ships no types for its worker module. `readPdfPageSize` imports it only for its
// effect: it sets `globalThis.pdfjsWorker`.
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs'
