/*
  Warnings:

  - You are about to drop the `LoginCode` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE `LoginCode` DROP FOREIGN KEY `LoginCode_sandboxId_fkey`;

-- DropForeignKey
ALTER TABLE `LoginCode` DROP FOREIGN KEY `LoginCode_sandboxId_userId_fkey`;

-- DropTable
DROP TABLE `LoginCode`;
