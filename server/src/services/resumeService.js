import path from "node:path";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";

export const MAX_RESUME_BYTES = 4 * 1024 * 1024;

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]); // PK\x03\x04 (DOCX)
const OLE2_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]); // Legacy .doc

export function validateResumeFile({ originalname, buffer, size }) {
  if (!buffer || !Buffer.isBuffer(buffer) || size === 0) {
    const err = new Error("Uploaded file is empty.");
    err.statusCode = 400;
    throw err;
  }

  if (size > MAX_RESUME_BYTES) {
    const err = new Error("Resume file exceeds the 4 MB limit.");
    err.statusCode = 400;
    throw err;
  }

  const ext = path.extname(originalname || "").toLowerCase();

  if (ext === ".doc" || buffer.subarray(0, 8).equals(OLE2_MAGIC)) {
    const err = new Error(
      "Legacy .doc files are not supported. Please convert your resume to .pdf or .docx."
    );
    err.statusCode = 400;
    throw err;
  }

  if (ext === ".pdf") {
    if (!buffer.subarray(0, 5).equals(PDF_MAGIC)) {
      const err = new Error("File signature does not match a valid PDF document.");
      err.statusCode = 400;
      throw err;
    }
    return "pdf";
  }

  if (ext === ".docx") {
    if (!buffer.subarray(0, 4).equals(ZIP_MAGIC)) {
      const err = new Error("File signature does not match a valid DOCX document.");
      err.statusCode = 400;
      throw err;
    }
    return "docx";
  }

  const err = new Error("Only PDF and DOCX resume files are supported.");
  err.statusCode = 400;
  throw err;
}

export async function extractResumeText({ buffer, fileType }) {
  let text = "";

  if (fileType === "pdf") {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      text = (result?.text || "").trim();
    } finally {
      await parser.destroy().catch(() => {});
    }

    const alphaNumCount = (text.match(/[a-zA-Z0-9]/g) || []).length;
    if (alphaNumCount < 50) {
      const err = new Error(
        "This PDF appears to be scanned or image-only. Please upload a text-based PDF or DOCX resume."
      );
      err.statusCode = 400;
      throw err;
    }
  } else if (fileType === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    text = (result?.value || "").trim();
    if (text.length < 30) {
      const err = new Error("Could not extract readable text from this DOCX file.");
      err.statusCode = 400;
      throw err;
    }
  } else {
    const err = new Error("Unsupported resume file type.");
    err.statusCode = 400;
    throw err;
  }

  return text;
}
