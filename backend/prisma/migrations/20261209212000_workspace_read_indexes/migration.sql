CREATE INDEX "job_opportunities_createdByUserId_idx" ON "job_opportunities"("createdByUserId");
CREATE INDEX "job_applications_userId_isArchived_updatedAt_id_idx" ON "job_applications"("userId", "isArchived", "updatedAt", "id");
