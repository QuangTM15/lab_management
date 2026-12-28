CREATE TYPE "MemberType" AS ENUM ('STUDENT', 'TEACHER');
ALTER TABLE "users" ADD COLUMN "memberType" "MemberType";
ALTER TABLE "users" ADD CONSTRAINT "users_member_profile_check" CHECK (
  "memberType" IS NULL OR
  ("memberType" = 'TEACHER' AND major IS NULL AND cohort IS NULL) OR
  ("memberType" = 'STUDENT' AND major IS NOT NULL AND major IN ('SE','AI','IC','AS','IA','IS','OTHER') AND (cohort IS NULL OR cohort ~ '^[0-9]{2}[A-Z]$'))
);
