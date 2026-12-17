UPDATE "public"."userinfo"
SET "type" = 'system'::"public"."TYPE", "updatedAt" = CURRENT_TIMESTAMP
WHERE "nationalNumber" = 'ADMIN000' AND "type" = 'admin'::"public"."TYPE";
