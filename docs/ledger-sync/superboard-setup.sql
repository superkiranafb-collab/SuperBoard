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
 "issues" JSONB NOT NULL, "candidateIds" JSONB NOT NULL, "linkedOrderId" TEXT UNIQUE,
 "reviewedBy" TEXT, "reviewedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "LedgerEvent_ownerId_state_idx" ON "LedgerEvent"("ownerId","state");
