-- CreateTable
CREATE TABLE "FollowIntent" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sourcePage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unsubscribedAt" TIMESTAMP(3),

    CONSTRAINT "FollowIntent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FollowIntent_email_kind_slug_key" ON "FollowIntent"("email", "kind", "slug");

-- CreateIndex
CREATE INDEX "FollowIntent_email_idx" ON "FollowIntent"("email");

-- CreateIndex
CREATE INDEX "FollowIntent_kind_slug_idx" ON "FollowIntent"("kind", "slug");
