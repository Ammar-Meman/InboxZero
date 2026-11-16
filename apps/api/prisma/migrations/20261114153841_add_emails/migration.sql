-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('IDLE', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('IMPORTANT', 'NORMAL', 'PROMOTION', 'LOW_PRIORITY');

-- CreateEnum
CREATE TYPE "Feedback" AS ENUM ('MATTERS', 'NOT_MATTERS');

-- AlterTable
ALTER TABLE "email_accounts" ADD COLUMN     "syncError" TEXT,
ADD COLUMN     "syncProcessed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "syncStatus" "SyncStatus" NOT NULL DEFAULT 'IDLE',
ADD COLUMN     "syncTotal" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "emails" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "senderName" TEXT,
    "senderAddress" TEXT NOT NULL,
    "senderDomain" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "snippet" TEXT NOT NULL,
    "labelIds" TEXT[],
    "isRead" BOOLEAN NOT NULL,
    "isDirectRecipient" BOOLEAN NOT NULL,
    "hasListHeaders" BOOLEAN NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "category" "Category" NOT NULL,
    "displayCategory" "Category" NOT NULL,
    "priorityScore" INTEGER NOT NULL,
    "reason" JSONB NOT NULL,
    "classificationVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "feedback" "Feedback",
    "deletedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "emails_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "emails_userId_receivedAt_idx" ON "emails"("userId", "receivedAt" DESC);

-- CreateIndex
CREATE INDEX "emails_userId_displayCategory_receivedAt_idx" ON "emails"("userId", "displayCategory", "receivedAt" DESC);

-- CreateIndex
CREATE INDEX "emails_accountId_receivedAt_idx" ON "emails"("accountId", "receivedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "emails_accountId_providerMessageId_key" ON "emails"("accountId", "providerMessageId");

-- AddForeignKey
ALTER TABLE "emails" ADD CONSTRAINT "emails_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emails" ADD CONSTRAINT "emails_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "email_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
