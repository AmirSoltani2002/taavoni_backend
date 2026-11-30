-- Keep existing values and uniqueness while allowing nonnumeric identifiers.
ALTER TABLE "public"."userinfo"
DROP CONSTRAINT "userinfo_identifier_non_negative",
ALTER COLUMN "identifier" TYPE TEXT USING "identifier"::TEXT;
