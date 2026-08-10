-- CreateEnum
CREATE TYPE "Venue" AS ENUM ('POLYMARKET', 'POLYMARKET_PERPS', 'FUNDING_PREDICTS', 'FUNDING_PERPETUALS');

-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('CONNECTED', 'DISCONNECTED', 'PENDING', 'ERROR');

-- CreateEnum
CREATE TYPE "IdentityProvider" AS ENUM ('DISCORD', 'TELEGRAM');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('WEB', 'DISCORD', 'TELEGRAM');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'DELIVERED', 'READ', 'FAILED');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_auth_nonce" (
    "id" TEXT NOT NULL,
    "walletAddress" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "chainId" INTEGER NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "wallet_auth_nonce_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bot_link_token" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "IdentityProvider" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bot_link_token_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userAgent" TEXT,
    "ipHash" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "application_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity_link" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "IdentityProvider" NOT NULL,
    "externalUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "identity_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_link" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "walletAddress" TEXT NOT NULL,
    "chainId" INTEGER NOT NULL,
    "walletType" TEXT,
    "signatureVerifiedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "linked_venue_account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "venue" "Venue" NOT NULL,
    "displayName" TEXT NOT NULL,
    "publicAccountIdentifier" TEXT NOT NULL,
    "walletAddress" TEXT,
    "externalAccountId" TEXT,
    "connectionStatus" "ConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "connectionMetadataJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "disconnectedAt" TIMESTAMP(3),

    CONSTRAINT "linked_venue_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_reference" (
    "id" TEXT NOT NULL,
    "venue" "Venue" NOT NULL,
    "externalMarketId" TEXT NOT NULL,
    "externalEventId" TEXT,
    "externalOutcomeId" TEXT,
    "displayTitleSnapshot" TEXT NOT NULL,
    "outcomeLabelSnapshot" TEXT,
    "canonicalUrl" TEXT,
    "firstReferencedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReferencedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_reference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_journal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "venueAccountId" TEXT NOT NULL,
    "marketReferenceId" TEXT,
    "externalTradeId" TEXT NOT NULL,
    "externalOrderId" TEXT,
    "side" TEXT NOT NULL,
    "quantity" TEXT NOT NULL,
    "entryPrice" TEXT NOT NULL,
    "exitPrice" TEXT,
    "realizedPnl" TEXT,
    "fee" TEXT,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "strategyTag" TEXT,
    "userNotes" TEXT,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trade_journal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "watchlist" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "watchlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "watchlist_item" (
    "id" TEXT NOT NULL,
    "watchlistId" TEXT NOT NULL,
    "marketReferenceId" TEXT NOT NULL,
    "venueAccountId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watchlist_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alert" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "venueAccountId" TEXT,
    "marketReferenceId" TEXT,
    "type" TEXT NOT NULL,
    "operator" TEXT NOT NULL,
    "thresholdDecimal" TEXT NOT NULL,
    "configurationJson" JSONB,
    "channelWeb" BOOLEAN NOT NULL DEFAULT true,
    "channelDiscord" BOOLEAN NOT NULL DEFAULT false,
    "channelTelegram" BOOLEAN NOT NULL DEFAULT false,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "cooldownSeconds" INTEGER NOT NULL DEFAULT 60,
    "lastTriggeredAt" TIMESTAMP(3),
    "venue" "Venue",
    "externalMarketId" TEXT,
    "externalOutcomeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alert_trigger" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "observedValue" TEXT,
    "triggeredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alert_trigger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_delivery" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "alertTriggerId" TEXT,
    "channel" "NotificationChannel" NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "target" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),

    CONSTRAINT "notification_delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_draft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "venueAccountId" TEXT NOT NULL,
    "venue" "Venue" NOT NULL,
    "instrumentType" TEXT NOT NULL,
    "externalMarketId" TEXT NOT NULL,
    "externalOutcomeId" TEXT,
    "side" TEXT NOT NULL,
    "orderType" TEXT NOT NULL,
    "amountType" TEXT NOT NULL,
    "amount" TEXT NOT NULL,
    "limitPrice" TEXT,
    "leverage" TEXT,
    "reduceOnly" BOOLEAN,
    "takeProfit" TEXT,
    "stopLoss" TEXT,
    "source" TEXT NOT NULL,
    "sourceContextId" TEXT,
    "marketTitle" TEXT,
    "outcomeLabel" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "reviewJson" JSONB,
    "priceSnapshot" TEXT,
    "orderFingerprint" TEXT,
    "signingPayloadJson" JSONB,
    "signingExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_draft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "secure_action_token" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUserId" TEXT,
    "purpose" TEXT NOT NULL DEFAULT 'ORDER_SIGN',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "secure_action_token_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_record" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "receiptJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_receipt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "draftId" TEXT,
    "venue" "Venue" NOT NULL,
    "externalOrderId" TEXT NOT NULL,
    "executionPrice" TEXT,
    "receiptJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_risk_policy" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "maxOrderUsd" TEXT,
    "maxMarketExposureUsd" TEXT,
    "maxCategoryExposureUsd" TEXT,
    "maxPortfolioAllocationPercent" TEXT,
    "maxLeverage" TEXT,
    "requireStopLossForPerps" BOOLEAN NOT NULL DEFAULT false,
    "maxDailyLossUsd" TEXT,
    "maxDailyLossPercent" TEXT,
    "blockOnViolation" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_risk_policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "venueAccountId" TEXT,
    "provider" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "startingBalance" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    "activeRuleSetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "challenge_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_rule_set" (
    "id" TEXT NOT NULL,
    "challengeAccountId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "profitTarget" TEXT NOT NULL,
    "maxDailyLoss" TEXT,
    "maxOverallDrawdown" TEXT,
    "consistencyLimitPercent" TEXT,
    "minimumTradingDays" INTEGER,
    "maximumCalendarDays" INTEGER,
    "drawdownMode" TEXT,
    "consistencyFormula" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenge_rule_set_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_daily_stat" (
    "id" TEXT NOT NULL,
    "challengeAccountId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "realizedPnl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenge_daily_stat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_event" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "correlationId" TEXT,
    "detailJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_auth_nonce_nonce_key" ON "wallet_auth_nonce"("nonce");

-- CreateIndex
CREATE INDEX "wallet_auth_nonce_walletAddress_idx" ON "wallet_auth_nonce"("walletAddress");

-- CreateIndex
CREATE UNIQUE INDEX "bot_link_token_tokenHash_key" ON "bot_link_token"("tokenHash");

-- CreateIndex
CREATE INDEX "bot_link_token_userId_idx" ON "bot_link_token"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "application_session_tokenHash_key" ON "application_session"("tokenHash");

-- CreateIndex
CREATE INDEX "application_session_userId_idx" ON "application_session"("userId");

-- CreateIndex
CREATE INDEX "identity_link_userId_idx" ON "identity_link"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "identity_link_provider_externalUserId_key" ON "identity_link"("provider", "externalUserId");

-- CreateIndex
CREATE INDEX "wallet_link_userId_idx" ON "wallet_link"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_link_walletAddress_chainId_key" ON "wallet_link"("walletAddress", "chainId");

-- CreateIndex
CREATE INDEX "linked_venue_account_userId_idx" ON "linked_venue_account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "market_reference_venue_externalMarketId_externalOutcomeId_key" ON "market_reference"("venue", "externalMarketId", "externalOutcomeId");

-- CreateIndex
CREATE INDEX "trade_journal_userId_idx" ON "trade_journal"("userId");

-- CreateIndex
CREATE INDEX "trade_journal_venueAccountId_idx" ON "trade_journal"("venueAccountId");

-- CreateIndex
CREATE INDEX "watchlist_userId_idx" ON "watchlist"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "watchlist_item_watchlistId_marketReferenceId_key" ON "watchlist_item"("watchlistId", "marketReferenceId");

-- CreateIndex
CREATE INDEX "alert_userId_idx" ON "alert"("userId");

-- CreateIndex
CREATE INDEX "alert_marketReferenceId_idx" ON "alert"("marketReferenceId");

-- CreateIndex
CREATE INDEX "alert_venue_externalMarketId_idx" ON "alert"("venue", "externalMarketId");

-- CreateIndex
CREATE UNIQUE INDEX "alert_trigger_dedupeKey_key" ON "alert_trigger"("dedupeKey");

-- CreateIndex
CREATE INDEX "alert_trigger_alertId_idx" ON "alert_trigger"("alertId");

-- CreateIndex
CREATE INDEX "notification_delivery_userId_status_idx" ON "notification_delivery"("userId", "status");

-- CreateIndex
CREATE INDEX "notification_delivery_status_idx" ON "notification_delivery"("status");

-- CreateIndex
CREATE INDEX "order_draft_userId_idx" ON "order_draft"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "secure_action_token_tokenHash_key" ON "secure_action_token"("tokenHash");

-- CreateIndex
CREATE INDEX "secure_action_token_draftId_idx" ON "secure_action_token"("draftId");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_record_userId_key_key" ON "idempotency_record"("userId", "key");

-- CreateIndex
CREATE INDEX "order_receipt_userId_idx" ON "order_receipt"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "user_risk_policy_userId_key" ON "user_risk_policy"("userId");

-- CreateIndex
CREATE INDEX "challenge_account_userId_idx" ON "challenge_account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "challenge_rule_set_challengeAccountId_version_key" ON "challenge_rule_set"("challengeAccountId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "challenge_daily_stat_challengeAccountId_day_key" ON "challenge_daily_stat"("challengeAccountId", "day");

-- CreateIndex
CREATE INDEX "audit_event_userId_idx" ON "audit_event"("userId");

-- CreateIndex
CREATE INDEX "audit_event_action_idx" ON "audit_event"("action");

-- AddForeignKey
ALTER TABLE "bot_link_token" ADD CONSTRAINT "bot_link_token_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_session" ADD CONSTRAINT "application_session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity_link" ADD CONSTRAINT "identity_link_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_link" ADD CONSTRAINT "wallet_link_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "linked_venue_account" ADD CONSTRAINT "linked_venue_account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_journal" ADD CONSTRAINT "trade_journal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_journal" ADD CONSTRAINT "trade_journal_venueAccountId_fkey" FOREIGN KEY ("venueAccountId") REFERENCES "linked_venue_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_journal" ADD CONSTRAINT "trade_journal_marketReferenceId_fkey" FOREIGN KEY ("marketReferenceId") REFERENCES "market_reference"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchlist" ADD CONSTRAINT "watchlist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchlist_item" ADD CONSTRAINT "watchlist_item_watchlistId_fkey" FOREIGN KEY ("watchlistId") REFERENCES "watchlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchlist_item" ADD CONSTRAINT "watchlist_item_marketReferenceId_fkey" FOREIGN KEY ("marketReferenceId") REFERENCES "market_reference"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchlist_item" ADD CONSTRAINT "watchlist_item_venueAccountId_fkey" FOREIGN KEY ("venueAccountId") REFERENCES "linked_venue_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert" ADD CONSTRAINT "alert_venueAccountId_fkey" FOREIGN KEY ("venueAccountId") REFERENCES "linked_venue_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert" ADD CONSTRAINT "alert_marketReferenceId_fkey" FOREIGN KEY ("marketReferenceId") REFERENCES "market_reference"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert_trigger" ADD CONSTRAINT "alert_trigger_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "alert"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_delivery" ADD CONSTRAINT "notification_delivery_alertTriggerId_fkey" FOREIGN KEY ("alertTriggerId") REFERENCES "alert_trigger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_rule_set" ADD CONSTRAINT "challenge_rule_set_challengeAccountId_fkey" FOREIGN KEY ("challengeAccountId") REFERENCES "challenge_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_daily_stat" ADD CONSTRAINT "challenge_daily_stat_challengeAccountId_fkey" FOREIGN KEY ("challengeAccountId") REFERENCES "challenge_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

