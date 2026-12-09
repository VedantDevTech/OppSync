import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError } from "@/lib/ai/errors";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { multiOpportunityExtractionSchema } from "@/lib/ai/validation";
import { buildMultimodalExtractionPrompt } from "@/prompts/opportunity-prompts";
import type { z } from "zod";

const ALLOWED_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_PDF_MIME = new Set(["application/pdf"]);
const MAX_BINARY_BYTES = 10 * 1024 * 1024; // 10 MB cap

export function validateMultimodalUpload(params: {
  inputType: "image" | "pdf";
  mimeType?: string;
  fileBase64?: string;
}): { mimeType: string; cleanBase64: string; byteLength: number } {
  const rawMime = (params.mimeType ?? "").toLowerCase().trim();
  const allowed =
    params.inputType === "image" ? ALLOWED_IMAGE_MIME : ALLOWED_PDF_MIME;

  if (!allowed.has(rawMime)) {
    throw new AiError(
      "UNSUPPORTED_FILE_TYPE",
      params.inputType === "image"
        ? "Unsupported image format. Upload PNG, JPEG, or WebP."
        : "Unsupported document format. Upload PDF.",
      400
    );
  }

  const rawBase64 = (params.fileBase64 ?? "")
    .replace(/^data:[^;]+;base64,/i, "")
    .trim();

  if (!rawBase64) {
    throw new AiError(
      "UNSUPPORTED_FILE_TYPE",
      "Uploaded file payload is empty.",
      400
    );
  }

  const byteLength = Math.floor((rawBase64.length * 3) / 4);
  if (byteLength > MAX_BINARY_BYTES) {
    throw new AiError(
      "FILE_TOO_LARGE",
      "Uploaded file exceeds the 10 MB security limit.",
      400
    );
  }

  return { mimeType: rawMime, cleanBase64: rawBase64, byteLength };
}

export async function analyzeDocumentOrImageWithGemini(params: {
  supabase: SupabaseClient;
  userId: string;
  inputType: "image" | "pdf";
  fileName: string;
  mimeType: string;
  fileBase64: string;
  availableCategories: string[];
}): Promise<{
  extracted: z.infer<typeof multiOpportunityExtractionSchema>;
  modelId: string;
}> {
  const validated = validateMultimodalUpload({
    inputType: params.inputType,
    mimeType: params.mimeType,
    fileBase64: params.fileBase64,
  });

  const prompt = buildMultimodalExtractionPrompt({
    fileKind: params.inputType,
    fileName: params.fileName,
    availableCategories: params.availableCategories,
  });

  const res = await generateStructuredWithGemini({
    supabase: params.supabase,
    userId: params.userId,
    feature: params.inputType === "image" ? "image_extraction" : "pdf_extraction",
    contents: [
      { text: prompt },
      {
        inlineData: {
          data: validated.cleanBase64,
          mimeType: validated.mimeType,
        },
      },
    ],
    schema: multiOpportunityExtractionSchema,
    preferredTier: "balanced",
    requiredCapabilities: [
      params.inputType === "image" ? "imageInput" : "pdfInput",
      "structuredOutput",
    ],
  });

  return { extracted: res.data, modelId: res.modelId };
}
