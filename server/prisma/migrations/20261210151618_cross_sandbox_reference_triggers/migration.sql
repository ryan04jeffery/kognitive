-- Cross-sandbox checks for optional references.
--
-- Required relations use composite (sandboxId, id) foreign keys, but Prisma cannot express a
-- composite relation that mixes a required column (sandboxId) with an optional one, so these
-- optional references are single-column foreign keys. These triggers close the gap: MySQL rejects
-- any insert or update whose optional reference points at a row in a different sandbox.
--
-- Prisma does not model triggers, so they live only in migrations. The schema-guard test
-- (src/db/tenancy.test.ts) checks that every entry in OPTIONAL_REFERENCES has both triggers.

CREATE TRIGGER `User_sandbox_refs_insert` BEFORE INSERT ON `User` FOR EACH ROW
BEGIN
  IF NEW.`teamId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `Team` WHERE `id` = NEW.`teamId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: User.teamId';
  END IF;
END;

CREATE TRIGGER `User_sandbox_refs_update` BEFORE UPDATE ON `User` FOR EACH ROW
BEGIN
  IF NEW.`teamId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `Team` WHERE `id` = NEW.`teamId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: User.teamId';
  END IF;
END;

CREATE TRIGGER `Auction_sandbox_refs_insert` BEFORE INSERT ON `Auction` FOR EACH ROW
BEGIN
  IF NEW.`currentLeaderId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `User` WHERE `id` = NEW.`currentLeaderId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: Auction.currentLeaderId';
  END IF;
  IF NEW.`winnerId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `User` WHERE `id` = NEW.`winnerId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: Auction.winnerId';
  END IF;
  IF NEW.`relistedFromId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `Auction` WHERE `id` = NEW.`relistedFromId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: Auction.relistedFromId';
  END IF;
END;

CREATE TRIGGER `Auction_sandbox_refs_update` BEFORE UPDATE ON `Auction` FOR EACH ROW
BEGIN
  IF NEW.`currentLeaderId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `User` WHERE `id` = NEW.`currentLeaderId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: Auction.currentLeaderId';
  END IF;
  IF NEW.`winnerId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `User` WHERE `id` = NEW.`winnerId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: Auction.winnerId';
  END IF;
  IF NEW.`relistedFromId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `Auction` WHERE `id` = NEW.`relistedFromId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: Auction.relistedFromId';
  END IF;
END;

CREATE TRIGGER `LedgerEntry_sandbox_refs_insert` BEFORE INSERT ON `LedgerEntry` FOR EACH ROW
BEGIN
  IF NEW.`auctionId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `Auction` WHERE `id` = NEW.`auctionId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: LedgerEntry.auctionId';
  END IF;
END;

CREATE TRIGGER `LedgerEntry_sandbox_refs_update` BEFORE UPDATE ON `LedgerEntry` FOR EACH ROW
BEGIN
  IF NEW.`auctionId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `Auction` WHERE `id` = NEW.`auctionId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: LedgerEntry.auctionId';
  END IF;
END;

CREATE TRIGGER `ChatMessage_sandbox_refs_insert` BEFORE INSERT ON `ChatMessage` FOR EACH ROW
BEGIN
  IF NEW.`teamId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `Team` WHERE `id` = NEW.`teamId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: ChatMessage.teamId';
  END IF;
END;

CREATE TRIGGER `ChatMessage_sandbox_refs_update` BEFORE UPDATE ON `ChatMessage` FOR EACH ROW
BEGIN
  IF NEW.`teamId` IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `Team` WHERE `id` = NEW.`teamId` AND `sandboxId` = NEW.`sandboxId`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'cross-sandbox reference: ChatMessage.teamId';
  END IF;
END;
