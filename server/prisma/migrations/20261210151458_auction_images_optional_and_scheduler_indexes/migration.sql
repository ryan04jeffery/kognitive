-- AlterTable
ALTER TABLE `Auction` MODIFY `imageUrl` VARCHAR(500) NULL;

-- CreateIndex
CREATE INDEX `Auction_status_endsAt_idx` ON `Auction`(`status`, `endsAt`);

-- CreateIndex
CREATE INDEX `Auction_status_startsAt_idx` ON `Auction`(`status`, `startsAt`);
