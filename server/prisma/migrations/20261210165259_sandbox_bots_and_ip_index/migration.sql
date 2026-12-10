-- AlterTable
ALTER TABLE `Sandbox` ADD COLUMN `botsEnabled` BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX `Sandbox_creatorIpHash_createdAt_idx` ON `Sandbox`(`creatorIpHash`, `createdAt`);
