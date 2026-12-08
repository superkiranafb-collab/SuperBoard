-- Additive migration AFTER superboard-setup.sql and procurement-upgrade.sql.
-- No business rows or example credentials. Apply once to isolated staging first.
BEGIN;
CREATE TABLE "LedgerReversal" (
 id text PRIMARY KEY,"requestId" text NOT NULL UNIQUE,"sourceType" text NOT NULL,
 "sourceId" text NOT NULL,fingerprint text NOT NULL,reason text NOT NULL,
 "reviewedBy" text NOT NULL,"refundedAmount" double precision NOT NULL,
 snapshot jsonb NOT NULL,"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE("sourceType","sourceId")
);
CREATE TABLE "LedgerAmendment" (
 id text PRIMARY KEY,"requestId" text NOT NULL UNIQUE,"sourceType" text NOT NULL,
 "sourceId" text NOT NULL,fingerprint text NOT NULL,reason text NOT NULL,
 "reviewedBy" text NOT NULL,snapshot jsonb NOT NULL,replacement jsonb NOT NULL,
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "LedgerAmendment_sourceType_sourceId_idx" ON "LedgerAmendment"("sourceType","sourceId");
CREATE TABLE "LedgerDeliveryIssue" (
 id text PRIMARY KEY,"ownerId" text NOT NULL,queue text NOT NULL,"jobId" text NOT NULL,
 message text NOT NULL,attempts integer NOT NULL DEFAULT 1,resolved boolean NOT NULL DEFAULT false,
 "updatedAt" timestamp(3) NOT NULL
);
CREATE INDEX "LedgerDeliveryIssue_resolved_updatedAt_idx" ON "LedgerDeliveryIssue"(resolved,"updatedAt");
CREATE TABLE "LedgerWorkerCursor" (
 queue text PRIMARY KEY,"createdAt" timestamp(3),"jobId" text,"updatedAt" timestamp(3) NOT NULL
);
COMMIT;
