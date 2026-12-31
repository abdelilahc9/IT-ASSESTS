CREATE TYPE "PdfGenerationStatus" AS ENUM ('PENDING', 'GENERATING', 'FAILED', 'READY');
CREATE TYPE "ReturnDisposition" AS ENUM ('RETURNED', 'NOT_RETURNED');
ALTER TYPE "AuditAction" ADD VALUE 'EMPLOYEE_DIRECTORY_SEARCH';

ALTER TABLE "documents"
ADD COLUMN "pdfGenerationStatus" "PdfGenerationStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "pdfGenerationError" TEXT,
ADD COLUMN "signatureDueAt" TIMESTAMP(3);

UPDATE "documents"
SET "pdfGenerationStatus" = CASE
  WHEN "originalPdfPath" IS NOT NULL THEN 'READY'::"PdfGenerationStatus"
  WHEN "status" = 'DRAFT' THEN 'FAILED'::"PdfGenerationStatus"
  ELSE 'READY'::"PdfGenerationStatus"
END;

ALTER TABLE "document_items"
ADD COLUMN "returnDisposition" "ReturnDisposition",
ADD COLUMN "exceptionReason" TEXT,
ADD COLUMN "exceptionApprovedAt" TIMESTAMP(3),
ADD COLUMN "exceptionApprovedById" TEXT,
ADD COLUMN "exceptionApprovalNote" TEXT;

ALTER TABLE "signed_files"
ADD COLUMN "signerName" TEXT,
ADD COLUMN "signerRole" TEXT,
ADD COLUMN "signatureDate" TIMESTAMP(3);

ALTER TABLE "document_files"
ADD COLUMN "signerName" TEXT,
ADD COLUMN "signerRole" TEXT,
ADD COLUMN "signatureDate" TIMESTAMP(3);

CREATE TABLE "document_reminders" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_reminders_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "document_reminders_documentId_createdAt_idx"
ON "document_reminders"("documentId", "createdAt");

ALTER TABLE "document_items"
ADD CONSTRAINT "document_items_exceptionApprovedById_fkey"
FOREIGN KEY ("exceptionApprovedById") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "document_reminders"
ADD CONSTRAINT "document_reminders_documentId_fkey"
FOREIGN KEY ("documentId") REFERENCES "documents"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "document_reminders"
ADD CONSTRAINT "document_reminders_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
