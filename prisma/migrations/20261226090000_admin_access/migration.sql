CREATE TABLE "AdminAccess" (
    "adminId" INTEGER NOT NULL,
    "disabledActions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AdminAccess_pkey" PRIMARY KEY ("adminId"),
    CONSTRAINT "AdminAccess_adminId_fkey" FOREIGN KEY ("adminId")
      REFERENCES "userinfo"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
