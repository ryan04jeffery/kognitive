-- CreateTable
CREATE TABLE `Sandbox` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('DEMO', 'BLANK') NOT NULL,
    `seed` INTEGER NOT NULL,
    `creatorIpHash` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastActiveAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Sandbox_lastActiveAt_idx`(`lastActiveAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Team` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `color` VARCHAR(20) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Team_sandboxId_id_key`(`sandboxId`, `id`),
    UNIQUE INDEX `Team_sandboxId_name_key`(`sandboxId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `displayName` VARCHAR(60) NOT NULL,
    `role` ENUM('ADMIN', 'USER') NOT NULL DEFAULT 'USER',
    `teamId` VARCHAR(191) NULL,
    `availableBalance` INTEGER NOT NULL DEFAULT 0,
    `heldBalance` INTEGER NOT NULL DEFAULT 0,
    `isBot` BOOLEAN NOT NULL DEFAULT false,
    `avatarColor` VARCHAR(20) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `User_sandboxId_teamId_idx`(`sandboxId`, `teamId`),
    UNIQUE INDEX `User_sandboxId_id_key`(`sandboxId`, `id`),
    UNIQUE INDEX `User_sandboxId_email_key`(`sandboxId`, `email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Session` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Session_tokenHash_key`(`tokenHash`),
    UNIQUE INDEX `Session_sandboxId_id_key`(`sandboxId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LoginCode` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `codeHash` VARCHAR(64) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LoginCode_sandboxId_userId_idx`(`sandboxId`, `userId`),
    UNIQUE INDEX `LoginCode_sandboxId_id_key`(`sandboxId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Auction` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `description` TEXT NOT NULL,
    `category` VARCHAR(40) NOT NULL,
    `imageUrl` VARCHAR(500) NOT NULL,
    `marketValue` INTEGER NOT NULL,
    `startingBid` INTEGER NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `status` ENUM('UPCOMING', 'LIVE', 'ENDED') NOT NULL DEFAULT 'UPCOMING',
    `resolution` ENUM('SOLD', 'UNSOLD', 'REASSIGNED', 'RELISTED') NULL,
    `currentBid` INTEGER NULL,
    `currentLeaderId` VARCHAR(191) NULL,
    `bidCount` INTEGER NOT NULL DEFAULT 0,
    `winnerId` VARCHAR(191) NULL,
    `version` INTEGER NOT NULL DEFAULT 0,
    `relistedFromId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Auction_sandboxId_status_endsAt_idx`(`sandboxId`, `status`, `endsAt`),
    INDEX `Auction_sandboxId_startsAt_idx`(`sandboxId`, `startsAt`),
    UNIQUE INDEX `Auction_sandboxId_id_key`(`sandboxId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Bid` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `auctionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `amount` INTEGER NOT NULL,
    `status` ENUM('LEADING', 'OUTBID', 'WON') NOT NULL DEFAULT 'LEADING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Bid_sandboxId_auctionId_createdAt_idx`(`sandboxId`, `auctionId`, `createdAt`),
    INDEX `Bid_sandboxId_userId_idx`(`sandboxId`, `userId`),
    UNIQUE INDEX `Bid_sandboxId_id_key`(`sandboxId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LedgerEntry` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `auctionId` VARCHAR(191) NULL,
    `type` ENUM('GRANT', 'ADJUST', 'HOLD', 'RELEASE', 'CAPTURE') NOT NULL,
    `amount` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LedgerEntry_sandboxId_userId_createdAt_idx`(`sandboxId`, `userId`, `createdAt`),
    INDEX `LedgerEntry_sandboxId_createdAt_idx`(`sandboxId`, `createdAt`),
    UNIQUE INDEX `LedgerEntry_sandboxId_id_key`(`sandboxId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Order` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `auctionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `amount` INTEGER NOT NULL,
    `deliveryMethod` ENUM('PICKUP', 'COURIER') NULL,
    `deliveryNote` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Order_sandboxId_userId_idx`(`sandboxId`, `userId`),
    UNIQUE INDEX `Order_sandboxId_id_key`(`sandboxId`, `id`),
    UNIQUE INDEX `Order_sandboxId_auctionId_key`(`sandboxId`, `auctionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Review` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `auctionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `rating` TINYINT NOT NULL,
    `body` VARCHAR(1000) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Review_sandboxId_status_idx`(`sandboxId`, `status`),
    UNIQUE INDEX `Review_sandboxId_id_key`(`sandboxId`, `id`),
    UNIQUE INDEX `Review_sandboxId_auctionId_userId_key`(`sandboxId`, `auctionId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Favourite` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `auctionId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Favourite_sandboxId_id_key`(`sandboxId`, `id`),
    UNIQUE INDEX `Favourite_sandboxId_userId_auctionId_key`(`sandboxId`, `userId`, `auctionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WishlistItem` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `auctionId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `WishlistItem_sandboxId_id_key`(`sandboxId`, `id`),
    UNIQUE INDEX `WishlistItem_sandboxId_userId_auctionId_key`(`sandboxId`, `userId`, `auctionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatMessage` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `channel` ENUM('GLOBAL', 'TEAM') NOT NULL,
    `teamId` VARCHAR(191) NULL,
    `userId` VARCHAR(191) NOT NULL,
    `body` VARCHAR(500) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChatMessage_sandboxId_channel_teamId_createdAt_idx`(`sandboxId`, `channel`, `teamId`, `createdAt`),
    UNIQUE INDEX `ChatMessage_sandboxId_id_key`(`sandboxId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Announcement` (
    `id` VARCHAR(191) NOT NULL,
    `sandboxId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `body` VARCHAR(1000) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Announcement_sandboxId_createdAt_idx`(`sandboxId`, `createdAt`),
    UNIQUE INDEX `Announcement_sandboxId_id_key`(`sandboxId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Team` ADD CONSTRAINT `Team_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_teamId_fkey` FOREIGN KEY (`teamId`) REFERENCES `Team`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Session` ADD CONSTRAINT `Session_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Session` ADD CONSTRAINT `Session_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LoginCode` ADD CONSTRAINT `LoginCode_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LoginCode` ADD CONSTRAINT `LoginCode_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Auction` ADD CONSTRAINT `Auction_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Auction` ADD CONSTRAINT `Auction_currentLeaderId_fkey` FOREIGN KEY (`currentLeaderId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Auction` ADD CONSTRAINT `Auction_winnerId_fkey` FOREIGN KEY (`winnerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Bid` ADD CONSTRAINT `Bid_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Bid` ADD CONSTRAINT `Bid_sandboxId_auctionId_fkey` FOREIGN KEY (`sandboxId`, `auctionId`) REFERENCES `Auction`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Bid` ADD CONSTRAINT `Bid_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LedgerEntry` ADD CONSTRAINT `LedgerEntry_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LedgerEntry` ADD CONSTRAINT `LedgerEntry_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LedgerEntry` ADD CONSTRAINT `LedgerEntry_auctionId_fkey` FOREIGN KEY (`auctionId`) REFERENCES `Auction`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_sandboxId_auctionId_fkey` FOREIGN KEY (`sandboxId`, `auctionId`) REFERENCES `Auction`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Review` ADD CONSTRAINT `Review_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Review` ADD CONSTRAINT `Review_sandboxId_auctionId_fkey` FOREIGN KEY (`sandboxId`, `auctionId`) REFERENCES `Auction`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Review` ADD CONSTRAINT `Review_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Favourite` ADD CONSTRAINT `Favourite_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Favourite` ADD CONSTRAINT `Favourite_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Favourite` ADD CONSTRAINT `Favourite_sandboxId_auctionId_fkey` FOREIGN KEY (`sandboxId`, `auctionId`) REFERENCES `Auction`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WishlistItem` ADD CONSTRAINT `WishlistItem_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WishlistItem` ADD CONSTRAINT `WishlistItem_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WishlistItem` ADD CONSTRAINT `WishlistItem_sandboxId_auctionId_fkey` FOREIGN KEY (`sandboxId`, `auctionId`) REFERENCES `Auction`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_teamId_fkey` FOREIGN KEY (`teamId`) REFERENCES `Team`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_sandboxId_userId_fkey` FOREIGN KEY (`sandboxId`, `userId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Announcement` ADD CONSTRAINT `Announcement_sandboxId_fkey` FOREIGN KEY (`sandboxId`) REFERENCES `Sandbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Announcement` ADD CONSTRAINT `Announcement_sandboxId_authorId_fkey` FOREIGN KEY (`sandboxId`, `authorId`) REFERENCES `User`(`sandboxId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;
