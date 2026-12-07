-- Additive schema only. STAGING FIRST; do not enable intake until both sides pass.
CREATE TABLE "LedgerMapping" (
 "id" TEXT PRIMARY KEY, "kind" TEXT NOT NULL, "externalKey" TEXT NOT NULL,
 "targetId" TEXT NOT NULL, "config" JSONB NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "LedgerMapping_kind_externalKey_key" ON "LedgerMapping"("kind","externalKey");
CREATE TABLE "LedgerEvent" (
 "id" TEXT PRIMARY KEY, "externalId" TEXT NOT NULL UNIQUE, "ownerId" TEXT NOT NULL,
 "revision" INTEGER NOT NULL, "digest" TEXT NOT NULL, "payload" JSONB NOT NULL,
 "historical" BOOLEAN NOT NULL DEFAULT false, "state" TEXT NOT NULL DEFAULT 'review',
 "issues" JSONB NOT NULL, "candidateIds" JSONB NOT NULL, "linkedOrderId" TEXT,
 "reviewedBy" TEXT, "reviewedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "LedgerEvent_ownerId_state_idx" ON "LedgerEvent"("ownerId","state");
-- Conflict audit extension (apply once, staging first).
CREATE TABLE "LedgerConflict" (
 "id" TEXT PRIMARY KEY, "externalId" TEXT NOT NULL, "ownerId" TEXT NOT NULL,
 "revision" INTEGER NOT NULL, "digest" TEXT NOT NULL, "payload" JSONB NOT NULL,
 "resolution" TEXT NOT NULL DEFAULT 'superboard_wins',
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "LedgerConflict_externalId_revision_digest_key" ON "LedgerConflict"("externalId","revision","digest");
CREATE INDEX "LedgerConflict_ownerId_createdAt_idx" ON "LedgerConflict"("ownerId","createdAt");

CREATE INDEX "LedgerEvent_linkedOrderId_idx" ON "LedgerEvent"("linkedOrderId");
CREATE TABLE "LedgerHistoryClaim" (
 "orderId" TEXT PRIMARY KEY, "eventIds" JSONB NOT NULL,
 "reviewedBy" TEXT NOT NULL, "reason" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
