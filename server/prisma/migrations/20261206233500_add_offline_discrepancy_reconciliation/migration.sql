-- CreateTable
CREATE TABLE `offline_discrepancies` (
    `id` VARCHAR(191) NOT NULL,
    `clientTxId` VARCHAR(191) NOT NULL,
    `fuelStationId` VARCHAR(191) NOT NULL,
    `reportedById` VARCHAR(191) NOT NULL,
    `farmerId` VARCHAR(191) NULL,
    `farmerCodeSnapshot` VARCHAR(191) NOT NULL,
    `farmerNameSnapshot` VARCHAR(191) NOT NULL,
    `fuelAuthorizationId` VARCHAR(191) NULL,
    `fuelTypeId` VARCHAR(191) NULL,
    `fuelTypeNameSnapshot` VARCHAR(191) NOT NULL,
    `quantityLiters` DECIMAL(10, 2) NOT NULL,
    `localNotes` TEXT NULL,
    `localCreatedAt` DATETIME(3) NULL,
    `localTimestampValid` BOOLEAN NOT NULL DEFAULT false,
    `reportedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `subCityIdSnapshot` VARCHAR(191) NULL,
    `subCityNameSnapshot` VARCHAR(191) NULL,
    `stationAssignmentStatusSnapshot` VARCHAR(191) NULL,
    `failureCode` VARCHAR(191) NULL,
    `failureReason` TEXT NULL,
    `status` ENUM('REPORTED', 'UNDER_INVESTIGATION', 'VERIFIED_PHYSICAL_DISPENSE', 'DISMISSED_NO_DISPENSE', 'RESOLVED') NOT NULL DEFAULT 'REPORTED',
    `agricultureNotes` TEXT NULL,
    `agricultureReviewedById` VARCHAR(191) NULL,
    `agricultureReviewedAt` DATETIME(3) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewNotes` TEXT NULL,
    `evidenceRef` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `offline_discrepancies_clientTxId_key`(`clientTxId`),
    INDEX `offline_discrepancies_fuelStationId_status_idx`(`fuelStationId`, `status`),
    INDEX `offline_discrepancies_farmerId_idx`(`farmerId`),
    INDEX `offline_discrepancies_status_reportedAt_idx`(`status`, `reportedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `offline_discrepancy_histories` (
    `id` VARCHAR(191) NOT NULL,
    `discrepancyId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `fromStatus` ENUM('REPORTED', 'UNDER_INVESTIGATION', 'VERIFIED_PHYSICAL_DISPENSE', 'DISMISSED_NO_DISPENSE', 'RESOLVED') NULL,
    `toStatus` ENUM('REPORTED', 'UNDER_INVESTIGATION', 'VERIFIED_PHYSICAL_DISPENSE', 'DISMISSED_NO_DISPENSE', 'RESOLVED') NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,
    `evidenceRef` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `offline_discrepancy_histories_discrepancyId_createdAt_idx`(`discrepancyId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `offline_discrepancies` ADD CONSTRAINT `offline_discrepancies_fuelStationId_fkey` FOREIGN KEY (`fuelStationId`) REFERENCES `fuel_stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `offline_discrepancies` ADD CONSTRAINT `offline_discrepancies_reportedById_fkey` FOREIGN KEY (`reportedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `offline_discrepancies` ADD CONSTRAINT `offline_discrepancies_farmerId_fkey` FOREIGN KEY (`farmerId`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `offline_discrepancies` ADD CONSTRAINT `offline_discrepancies_fuelAuthorizationId_fkey` FOREIGN KEY (`fuelAuthorizationId`) REFERENCES `fuel_authorizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `offline_discrepancies` ADD CONSTRAINT `offline_discrepancies_fuelTypeId_fkey` FOREIGN KEY (`fuelTypeId`) REFERENCES `fuel_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `offline_discrepancies` ADD CONSTRAINT `offline_discrepancies_agricultureReviewedById_fkey` FOREIGN KEY (`agricultureReviewedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `offline_discrepancies` ADD CONSTRAINT `offline_discrepancies_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `offline_discrepancy_histories` ADD CONSTRAINT `offline_discrepancy_histories_discrepancyId_fkey` FOREIGN KEY (`discrepancyId`) REFERENCES `offline_discrepancies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `offline_discrepancy_histories` ADD CONSTRAINT `offline_discrepancy_histories_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

