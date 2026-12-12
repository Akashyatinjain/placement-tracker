-- CreateEnum
CREATE TYPE "RevisionRating" AS ENUM ('FORGOT', 'DIFFICULT', 'REMEMBERED_WITH_HELP', 'COMFORTABLE', 'MASTERED');

-- CreateEnum
CREATE TYPE "DailyPlanItemType" AS ENUM ('CONCEPT', 'NEW_PROBLEM', 'REVISION');

-- AlterEnum
ALTER TYPE "ProblemStatus" ADD VALUE IF NOT EXISTS 'IN_PROGRESS';
ALTER TYPE "ProblemStatus" ADD VALUE IF NOT EXISTS 'STUCK';
ALTER TYPE "ProblemStatus" ADD VALUE IF NOT EXISTS 'SOLVED_WITH_HELP';
ALTER TYPE "ProblemStatus" ADD VALUE IF NOT EXISTS 'MASTERED';

-- AlterTable
ALTER TABLE "coding_problems" ADD COLUMN IF NOT EXISTS "estimatedMinutes" INTEGER NOT NULL DEFAULT 25,
ADD COLUMN IF NOT EXISTS "expectedSpaceComplexity" TEXT,
ADD COLUMN IF NOT EXISTS "expectedTimeComplexity" TEXT,
ADD COLUMN IF NOT EXISTS "isCoreMilestone" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "pattern" TEXT,
ADD COLUMN IF NOT EXISTS "stepNumber" INTEGER,
ADD COLUMN IF NOT EXISTS "subtopic" TEXT;

-- AlterTable
ALTER TABLE "coding_statistics" ADD COLUMN IF NOT EXISTS "longestStreak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "recentSubmissions" JSONB;

-- AlterTable
ALTER TABLE "problem_progress" ADD COLUMN IF NOT EXISTS "approachUsed" TEXT,
ADD COLUMN IF NOT EXISTS "codeSnippet" TEXT,
ADD COLUMN IF NOT EXISTS "dataOrigin" "SyncDataOrigin" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN IF NOT EXISTS "difficultyExperienced" TEXT,
ADD COLUMN IF NOT EXISTS "edgeCasesNoted" TEXT,
ADD COLUMN IF NOT EXISTS "externalSubmissionUrl" TEXT,
ADD COLUMN IF NOT EXISTS "firstSolvedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "lastAttemptedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "lastRevisedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "lastRevisionRating" "RevisionRating",
ADD COLUMN IF NOT EXISTS "mistakesMade" TEXT,
ADD COLUMN IF NOT EXISTS "requiredHelp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "revisionCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "spaceComplexityRecorded" TEXT,
ADD COLUMN IF NOT EXISTS "timeComplexityRecorded" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "problem_attempts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "status" "ProblemStatus" NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 0,
    "difficultyExperienced" TEXT,
    "requiredHelp" BOOLEAN NOT NULL DEFAULT false,
    "approachNotes" TEXT,
    "mistakes" TEXT,
    "edgeCases" TEXT,
    "timeComplexity" TEXT,
    "spaceComplexity" TEXT,
    "externalSubmissionUrl" TEXT,
    "dataOrigin" "SyncDataOrigin" NOT NULL DEFAULT 'MANUAL',
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "problem_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "revision_histories" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "rating" "RevisionRating" NOT NULL,
    "previousIntervalDays" INTEGER NOT NULL,
    "newIntervalDays" INTEGER NOT NULL,
    "notes" TEXT,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "revision_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "study_sheet_problems" (
    "id" TEXT NOT NULL,
    "studySheetId" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_sheet_problems_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "dsa_study_goals" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dailyTarget" INTEGER NOT NULL DEFAULT 3,
    "weeklyTarget" INTEGER NOT NULL DEFAULT 18,
    "dailyMinutes" INTEGER NOT NULL DEFAULT 90,
    "targetCompletionDate" TIMESTAMP(3),
    "preferredDifficulty" TEXT NOT NULL DEFAULT 'BALANCED',
    "preferredLanguage" TEXT NOT NULL DEFAULT 'JavaScript',
    "availableDaysPerWeek" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5, 6]::INTEGER[],
    "upcomingInterviewDate" TIMESTAMP(3),
    "revisionIntervals" INTEGER[] DEFAULT ARRAY[2, 7, 14, 30, 60]::INTEGER[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dsa_study_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "daily_study_plan_items" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planDate" TIMESTAMP(3) NOT NULL,
    "itemType" "DailyPlanItemType" NOT NULL DEFAULT 'NEW_PROBLEM',
    "stepNumber" INTEGER,
    "problemId" TEXT,
    "title" TEXT NOT NULL,
    "estimatedMinutes" INTEGER NOT NULL DEFAULT 25,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "rescheduledFrom" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_study_plan_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "problem_attempts_userId_problemId_attemptedAt_idx" ON "problem_attempts"("userId", "problemId", "attemptedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "problem_attempts_userId_attemptedAt_idx" ON "problem_attempts"("userId", "attemptedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "revision_histories_userId_problemId_reviewedAt_idx" ON "revision_histories"("userId", "problemId", "reviewedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "revision_histories_userId_reviewedAt_idx" ON "revision_histories"("userId", "reviewedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "study_sheet_problems_problemId_idx" ON "study_sheet_problems"("problemId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "study_sheet_problems_studySheetId_problemId_key" ON "study_sheet_problems"("studySheetId", "problemId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "dsa_study_goals_userId_key" ON "dsa_study_goals"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "daily_study_plan_items_userId_planDate_idx" ON "daily_study_plan_items"("userId", "planDate");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "coding_problems_stepNumber_difficulty_idx" ON "coding_problems"("stepNumber", "difficulty");

-- AddForeignKey
ALTER TABLE "problem_attempts" ADD CONSTRAINT "problem_attempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "problem_attempts" ADD CONSTRAINT "problem_attempts_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "coding_problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revision_histories" ADD CONSTRAINT "revision_histories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revision_histories" ADD CONSTRAINT "revision_histories_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "coding_problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sheet_problems" ADD CONSTRAINT "study_sheet_problems_studySheetId_fkey" FOREIGN KEY ("studySheetId") REFERENCES "study_sheets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sheet_problems" ADD CONSTRAINT "study_sheet_problems_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "coding_problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dsa_study_goals" ADD CONSTRAINT "dsa_study_goals_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_study_plan_items" ADD CONSTRAINT "daily_study_plan_items_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_study_plan_items" ADD CONSTRAINT "daily_study_plan_items_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "coding_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;
