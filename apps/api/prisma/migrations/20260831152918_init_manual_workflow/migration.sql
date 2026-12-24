-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'IT_MANAGER', 'IT_AGENT', 'VIEWER');

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('LOCAL', 'ENTRA_ID');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('AFFECTATION', 'DECHARGE', 'REMPLACEMENT');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('DRAFT', 'GENERATED', 'PRINTED', 'WAITING_SIGNATURE', 'SIGNED', 'ARCHIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReturnCondition" AS ENUM ('BON_ETAT', 'EN_PANNE', 'ENDOMMAGE', 'PERDU', 'MANQUANT', 'AUTRE');

-- CreateEnum
CREATE TYPE "ReplacementReason" AS ENUM ('PANNE', 'CASSE', 'PERTE', 'VOL', 'OBSOLESCENCE', 'UPGRADE', 'AUTRE');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'CREATE_DOCUMENT', 'GENERATE_PDF', 'PRINT_DOCUMENT', 'UPLOAD_SIGNED_DOCUMENT', 'DOWNLOAD_DOCUMENT', 'VIEW_DOCUMENT', 'CHANGE_STATUS', 'CANCEL_DOCUMENT', 'JIRA_SYNC_ERROR', 'JIRA_SEARCH', 'CONFIGURATION_CHANGE', 'ACCESS_DENIED', 'MOBILE_UPLOAD_LINK_CREATED', 'MOBILE_UPLOAD_RECEIVED', 'DOCUMENT_MARKED_SIGNED', 'DOCUMENT_REOPENED');

-- CreateEnum
CREATE TYPE "DocumentFileType" AS ENUM ('GENERATED_PDF', 'SIGNED_DOCUMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "DocumentFileSource" AS ENUM ('SYSTEM', 'PC_UPLOAD', 'MOBILE_UPLOAD');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "passwordHash" TEXT,
    "authProvider" "AuthProvider" NOT NULL DEFAULT 'LOCAL',
    "entraObjectId" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'IT_AGENT',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_references" (
    "id" TEXT NOT NULL,
    "jiraAccountId" TEXT NOT NULL,
    "fullNameSnapshot" TEXT NOT NULL,
    "emailSnapshot" TEXT NOT NULL,
    "employeeNumberSnapshot" TEXT,
    "departmentSnapshot" TEXT,
    "jobTitleSnapshot" TEXT,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "idempotencyKey" TEXT,
    "employeeExternalId" TEXT,
    "employeeNameSnapshot" TEXT NOT NULL,
    "employeeEmailSnapshot" TEXT,
    "employeeNumberSnapshot" TEXT,
    "employeeDepartmentSnapshot" TEXT,
    "employeeJobTitleSnapshot" TEXT,
    "employeeSiteSnapshot" TEXT,
    "createdById" TEXT NOT NULL,
    "technicianNameSnapshot" TEXT NOT NULL,
    "operationDate" TIMESTAMP(3) NOT NULL,
    "comments" TEXT,
    "isOffboarding" BOOLEAN NOT NULL DEFAULT false,
    "replacementReason" "ReplacementReason",
    "qrToken" TEXT NOT NULL,
    "originalPdfPath" TEXT,
    "signedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_items" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "jiraAssetId" TEXT,
    "assetTypeSnapshot" TEXT NOT NULL,
    "assetNameSnapshot" TEXT NOT NULL,
    "brandSnapshot" TEXT,
    "modelSnapshot" TEXT NOT NULL,
    "assetTagSnapshot" TEXT,
    "serialNumberSnapshot" TEXT NOT NULL,
    "comment" TEXT,
    "previousJiraAssetId" TEXT,
    "previousSerialNumberSnapshot" TEXT,
    "previousModelSnapshot" TEXT,
    "returnCondition" "ReturnCondition",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "signed_files" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "checksumSha256" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "signed_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_status_history" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "fromStatus" "DocumentStatus",
    "toStatus" "DocumentStatus" NOT NULL,
    "changedById" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "document_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_sequences" (
    "type" "DocumentType" NOT NULL,
    "year" INTEGER NOT NULL,
    "lastValue" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "document_sequences_pkey" PRIMARY KEY ("type","year")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" "AuditAction" NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "metadata" JSONB,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "application_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "document_files" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "type" "DocumentFileType" NOT NULL,
    "source" "DocumentFileSource" NOT NULL DEFAULT 'SYSTEM',
    "storagePath" TEXT NOT NULL,
    "originalFileName" TEXT,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "checksumSha256" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mobile_upload_tokens" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mobile_upload_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_entraObjectId_key" ON "users"("entraObjectId");

-- CreateIndex
CREATE UNIQUE INDEX "employee_references_jiraAccountId_key" ON "employee_references"("jiraAccountId");

-- CreateIndex
CREATE INDEX "employee_references_emailSnapshot_idx" ON "employee_references"("emailSnapshot");

-- CreateIndex
CREATE INDEX "employee_references_fullNameSnapshot_idx" ON "employee_references"("fullNameSnapshot");

-- CreateIndex
CREATE UNIQUE INDEX "documents_reference_key" ON "documents"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "documents_idempotencyKey_key" ON "documents"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "documents_qrToken_key" ON "documents"("qrToken");

-- CreateIndex
CREATE INDEX "documents_type_idx" ON "documents"("type");

-- CreateIndex
CREATE INDEX "documents_status_idx" ON "documents"("status");

-- CreateIndex
CREATE INDEX "documents_employeeExternalId_idx" ON "documents"("employeeExternalId");

-- CreateIndex
CREATE INDEX "documents_employeeEmailSnapshot_idx" ON "documents"("employeeEmailSnapshot");

-- CreateIndex
CREATE INDEX "documents_employeeNumberSnapshot_idx" ON "documents"("employeeNumberSnapshot");

-- CreateIndex
CREATE INDEX "documents_operationDate_idx" ON "documents"("operationDate");

-- CreateIndex
CREATE INDEX "document_items_documentId_idx" ON "document_items"("documentId");

-- CreateIndex
CREATE INDEX "document_items_jiraAssetId_idx" ON "document_items"("jiraAssetId");

-- CreateIndex
CREATE INDEX "document_items_serialNumberSnapshot_idx" ON "document_items"("serialNumberSnapshot");

-- CreateIndex
CREATE INDEX "document_items_assetTagSnapshot_idx" ON "document_items"("assetTagSnapshot");

-- CreateIndex
CREATE INDEX "signed_files_documentId_idx" ON "signed_files"("documentId");

-- CreateIndex
CREATE INDEX "document_status_history_documentId_idx" ON "document_status_history"("documentId");

-- CreateIndex
CREATE INDEX "audit_logs_userId_idx" ON "audit_logs"("userId");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_entityType_entityId_idx" ON "audit_logs"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_timestamp_idx" ON "audit_logs"("timestamp");

-- CreateIndex
CREATE INDEX "document_files_documentId_idx" ON "document_files"("documentId");

-- CreateIndex
CREATE INDEX "document_files_type_idx" ON "document_files"("type");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_upload_tokens_tokenHash_key" ON "mobile_upload_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "mobile_upload_tokens_documentId_idx" ON "mobile_upload_tokens"("documentId");

-- CreateIndex
CREATE INDEX "mobile_upload_tokens_expiresAt_idx" ON "mobile_upload_tokens"("expiresAt");

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_items" ADD CONSTRAINT "document_items_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signed_files" ADD CONSTRAINT "signed_files_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signed_files" ADD CONSTRAINT "signed_files_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_status_history" ADD CONSTRAINT "document_status_history_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_status_history" ADD CONSTRAINT "document_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_settings" ADD CONSTRAINT "application_settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_files" ADD CONSTRAINT "document_files_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_files" ADD CONSTRAINT "document_files_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_upload_tokens" ADD CONSTRAINT "mobile_upload_tokens_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_upload_tokens" ADD CONSTRAINT "mobile_upload_tokens_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
