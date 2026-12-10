-- Every auction now belongs to a team, and only that team's members can bid on it.
--
-- Existing auctions are given their sandbox's oldest team. Sandboxes that have auctions but no
-- teams at all can't be migrated meaningfully; they're disposable demo sandboxes, so they are
-- deleted (everything in them cascades).

-- AlterTable
ALTER TABLE `Auction` ADD COLUMN `teamId` VARCHAR(191) NULL;

UPDATE `Auction` a
SET a.`teamId` = (
  SELECT t.`id` FROM `Team` t
  WHERE t.`sandboxId` = a.`sandboxId`
  ORDER BY t.`createdAt`, t.`id`
  LIMIT 1
);

DELETE FROM `Sandbox` WHERE `id` IN (
  SELECT `sandboxId` FROM (SELECT DISTINCT `sandboxId` FROM `Auction` WHERE `teamId` IS NULL) AS orphaned
);

ALTER TABLE `Auction` MODIFY `teamId` VARCHAR(191) NOT NULL;

-- CreateIndex
CREATE INDEX `Auction_sandboxId_teamId_idx` ON `Auction`(`sandboxId`, `teamId`);

-- AddForeignKey
ALTER TABLE `Auction` ADD CONSTRAINT `Auction_sandboxId_teamId_fkey` FOREIGN KEY (`sandboxId`, `teamId`) REFERENCES `Team`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;
