-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "cartFollowUpDelayHours" INTEGER NOT NULL DEFAULT 6,
ADD COLUMN     "cartFollowUpEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cartFollowUpMessage" TEXT;

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "cartFollowUpSentAt" TIMESTAMP(3),
ADD COLUMN     "handoffAt" TIMESTAMP(3),
ADD COLUMN     "handoffReason" TEXT,
ADD COLUMN     "handoffSummary" TEXT,
ADD COLUMN     "needsHuman" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ReplyTemplate" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReplyTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReplyTemplate_storeId_idx" ON "ReplyTemplate"("storeId");

-- CreateIndex
CREATE INDEX "Message_conversationId_idx" ON "Message"("conversationId");

-- AddForeignKey
ALTER TABLE "ReplyTemplate" ADD CONSTRAINT "ReplyTemplate_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

