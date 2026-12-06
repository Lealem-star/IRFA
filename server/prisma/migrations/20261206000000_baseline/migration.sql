-- CreateTable
CREATE TABLE `offices` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAmharic` VARCHAR(191) NULL,
    `type` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `offices_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_stations` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `location` VARCHAR(191) NOT NULL,
    `contactPerson` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `licenseNumber` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `company` VARCHAR(191) NULL,
    `nameAmharic` VARCHAR(191) NULL,

    UNIQUE INDEX `fuel_stations_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `username` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `fullName` VARCHAR(191) NOT NULL,
    `language` VARCHAR(2) NOT NULL DEFAULT 'en',
    `role` ENUM('AGRICULTURE_OFFICE', 'TRADE_OFFICE', 'STATION_ADMIN', 'SYSTEM_ADMIN') NOT NULL,
    `officeId` VARCHAR(191) NULL,
    `fuelStationId` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `avatarUrl` VARCHAR(191) NULL,

    UNIQUE INDEX `users_username_key`(`username`),
    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_role_idx`(`role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `locations` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `subCity` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `locations_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sub_cities` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAmharic` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sub_cities_code_key`(`code`),
    UNIQUE INDEX `sub_cities_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `kebeles` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `subCityId` VARCHAR(191) NULL,
    `locationId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `kebeles_code_key`(`code`),
    INDEX `kebeles_subCityId_idx`(`subCityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_types` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameAmharic` VARCHAR(191) NULL,
    `code` VARCHAR(191) NOT NULL,
    `unit` VARCHAR(191) NOT NULL DEFAULT 'Liters',
    `currentPricePerLiter` DECIMAL(10, 2) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fuel_types_name_key`(`name`),
    UNIQUE INDEX `fuel_types_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `farmers` (
    `id` VARCHAR(191) NOT NULL,
    `farmerCode` VARCHAR(191) NOT NULL,
    `fullName` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `nationalId` VARCHAR(191) NULL,
    `photoUrl` VARCHAR(191) NULL,
    `kebeleId` VARCHAR(191) NOT NULL,
    `eligibilityStatus` ENUM('ELIGIBLE', 'UNDER_REVIEW', 'SUSPENDED', 'INELIGIBLE') NOT NULL DEFAULT 'ELIGIBLE',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `suspensionReason` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `declaredFuelLiters` DECIMAL(10, 2) NULL,
    `declaredDieselLiters` DECIMAL(10, 2) NULL,
    `declaredBenzeneLiters` DECIMAL(10, 2) NULL,
    `gender` VARCHAR(191) NULL,
    `subCityId` VARCHAR(191) NULL,

    UNIQUE INDEX `farmers_farmerCode_key`(`farmerCode`),
    UNIQUE INDEX `farmers_nationalId_key`(`nationalId`),
    INDEX `farmers_farmerCode_idx`(`farmerCode`),
    INDEX `farmers_eligibilityStatus_idx`(`eligibilityStatus`),
    INDEX `farmers_subCityId_idx`(`subCityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `farmer_irrigation_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `farmerId` VARCHAR(191) NOT NULL,
    `landSizeHectares` DECIMAL(8, 2) NOT NULL,
    `waterSource` ENUM('LAKE_TANA', 'BLUE_NILE', 'BOREHOLE', 'RIVER_DIVERSION', 'OTHER') NOT NULL DEFAULT 'LAKE_TANA',
    `waterSourceDetail` VARCHAR(191) NULL,
    `pumpFuelType` VARCHAR(191) NOT NULL,
    `pumpHorsepower` VARCHAR(191) NULL,
    `pumpModel` VARCHAR(191) NULL,
    `primaryCrops` VARCHAR(191) NULL,
    `irrigationSeason` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `declaredFuelLiters` DECIMAL(10, 2) NULL,
    `declaredDieselLiters` DECIMAL(10, 2) NULL,
    `declaredBenzeneLiters` DECIMAL(10, 2) NULL,

    UNIQUE INDEX `farmer_irrigation_profiles_farmerId_key`(`farmerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `farmer_cards` (
    `id` VARCHAR(191) NOT NULL,
    `farmerId` VARCHAR(191) NOT NULL,
    `cardSerialNumber` VARCHAR(191) NOT NULL,
    `qrToken` VARCHAR(191) NOT NULL,
    `status` ENUM('ACTIVE', 'PENDING', 'LOST', 'DEACTIVATED') NOT NULL DEFAULT 'ACTIVE',
    `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NULL,
    `deactivatedAt` DATETIME(3) NULL,
    `deactivationReason` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `farmer_cards_cardSerialNumber_key`(`cardSerialNumber`),
    UNIQUE INDEX `farmer_cards_qrToken_key`(`qrToken`),
    INDEX `farmer_cards_qrToken_idx`(`qrToken`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `monthly_allocations` (
    `id` VARCHAR(191) NOT NULL,
    `farmerId` VARCHAR(191) NOT NULL,
    `fuelTypeId` VARCHAR(191) NOT NULL,
    `month` INTEGER NOT NULL,
    `year` INTEGER NOT NULL,
    `allocatedLiters` DECIMAL(10, 2) NOT NULL,
    `usedLiters` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `remainingLiters` DECIMAL(10, 2) NOT NULL,
    `status` ENUM('PLANNED', 'SUBMITTED', 'ACTIVE', 'EXHAUSTED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `notes` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `monthly_allocations_month_year_idx`(`month`, `year`),
    UNIQUE INDEX `monthly_allocations_farmerId_fuelTypeId_month_year_key`(`farmerId`, `fuelTypeId`, `month`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_requests` (
    `id` VARCHAR(191) NOT NULL,
    `requestNumber` VARCHAR(191) NOT NULL,
    `periodMonth` INTEGER NOT NULL,
    `periodYear` INTEGER NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `totalFarmersCount` INTEGER NOT NULL DEFAULT 0,
    `totalLitersRequested` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `totalLitersApproved` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `status` ENUM('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'RETURNED') NOT NULL DEFAULT 'SUBMITTED',
    `submittedById` VARCHAR(191) NOT NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewRemarks` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fuel_requests_requestNumber_key`(`requestNumber`),
    INDEX `fuel_requests_status_idx`(`status`),
    INDEX `fuel_requests_periodMonth_periodYear_idx`(`periodMonth`, `periodYear`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_request_history` (
    `id` VARCHAR(191) NOT NULL,
    `fuelRequestId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `fromStatus` ENUM('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'RETURNED') NULL,
    `toStatus` ENUM('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'RETURNED') NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `feedback` TEXT NULL,
    `snapshotData` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fuel_request_history_fuelRequestId_idx`(`fuelRequestId`),
    INDEX `fuel_request_history_actorId_idx`(`actorId`),
    INDEX `fuel_request_history_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_request_items` (
    `id` VARCHAR(191) NOT NULL,
    `fuelRequestId` VARCHAR(191) NOT NULL,
    `farmerId` VARCHAR(191) NOT NULL,
    `fuelTypeId` VARCHAR(191) NOT NULL,
    `requestedLiters` DECIMAL(10, 2) NOT NULL,
    `approvedLiters` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `itemStatus` ENUM('PENDING', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `remarks` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fuel_request_items_fuelRequestId_farmerId_fuelTypeId_key`(`fuelRequestId`, `farmerId`, `fuelTypeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_authorizations` (
    `id` VARCHAR(191) NOT NULL,
    `authCode` VARCHAR(191) NOT NULL,
    `fuelRequestId` VARCHAR(191) NOT NULL,
    `fuelRequestItemId` VARCHAR(191) NOT NULL,
    `farmerId` VARCHAR(191) NOT NULL,
    `fuelTypeId` VARCHAR(191) NOT NULL,
    `authorizedLiters` DECIMAL(10, 2) NOT NULL,
    `consumedLiters` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `remainingLiters` DECIMAL(10, 2) NOT NULL,
    `validFrom` DATETIME(3) NOT NULL,
    `validTo` DATETIME(3) NOT NULL,
    `status` ENUM('ACTIVE', 'EXHAUSTED', 'EXPIRED', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
    `remarks` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fuel_authorizations_authCode_key`(`authCode`),
    UNIQUE INDEX `fuel_authorizations_fuelRequestItemId_key`(`fuelRequestItemId`),
    INDEX `fuel_authorizations_authCode_idx`(`authCode`),
    INDEX `fuel_authorizations_farmerId_idx`(`farmerId`),
    INDEX `fuel_authorizations_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `station_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `fuelAuthorizationId` VARCHAR(191) NOT NULL,
    `fuelStationId` VARCHAR(191) NOT NULL,
    `assignedById` VARCHAR(191) NOT NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` ENUM('ACTIVE', 'TRANSFERRED', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
    `notes` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `station_assignments_fuelStationId_idx`(`fuelStationId`),
    UNIQUE INDEX `station_assignments_fuelAuthorizationId_fuelStationId_key`(`fuelAuthorizationId`, `fuelStationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `station_sub_city_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `subCityId` VARCHAR(191) NOT NULL,
    `fuelStationId` VARCHAR(191) NOT NULL,
    `assignedById` VARCHAR(191) NOT NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` ENUM('ACTIVE', 'TRANSFERRED', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
    `notes` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `station_sub_city_assignments_subCityId_idx`(`subCityId`),
    INDEX `station_sub_city_assignments_fuelStationId_idx`(`fuelStationId`),
    UNIQUE INDEX `station_sub_city_assignments_subCityId_fuelStationId_key`(`subCityId`, `fuelStationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `receiptNumber` VARCHAR(191) NOT NULL,
    `fuelStationId` VARCHAR(191) NOT NULL,
    `operatorId` VARCHAR(191) NOT NULL,
    `farmerId` VARCHAR(191) NOT NULL,
    `fuelAuthorizationId` VARCHAR(191) NOT NULL,
    `fuelTypeId` VARCHAR(191) NOT NULL,
    `quantityLiters` DECIMAL(10, 2) NOT NULL,
    `pricePerLiter` DECIMAL(10, 2) NOT NULL,
    `totalAmount` DECIMAL(10, 2) NOT NULL,
    `transactionDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` ENUM('COMPLETED', 'VOIDED') NOT NULL DEFAULT 'COMPLETED',
    `notes` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fuel_transactions_receiptNumber_key`(`receiptNumber`),
    INDEX `fuel_transactions_receiptNumber_idx`(`receiptNumber`),
    INDEX `fuel_transactions_fuelStationId_idx`(`fuelStationId`),
    INDEX `fuel_transactions_farmerId_idx`(`farmerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification_logs` (
    `id` VARCHAR(191) NOT NULL,
    `fuelStationId` VARCHAR(191) NOT NULL,
    `operatorId` VARCHAR(191) NOT NULL,
    `farmerId` VARCHAR(191) NULL,
    `scannedToken` VARCHAR(191) NOT NULL,
    `result` ENUM('SUCCESS', 'REJECTED') NOT NULL,
    `rejectionReason` VARCHAR(191) NULL,
    `ipAddress` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `verification_logs_fuelStationId_idx`(`fuelStationId`),
    INDEX `verification_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `entityType` VARCHAR(191) NOT NULL,
    `entityId` VARCHAR(191) NULL,
    `details` TEXT NULL,
    `ipAddress` VARCHAR(191) NULL,
    `userAgent` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_userId_idx`(`userId`),
    INDEX `audit_logs_entityType_idx`(`entityType`),
    INDEX `audit_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `system_settings` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `value` TEXT NOT NULL,
    `category` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `system_settings_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fuel_shortages` (
    `id` VARCHAR(191) NOT NULL,
    `fuelStationId` VARCHAR(191) NOT NULL,
    `fuelTypeId` VARCHAR(191) NOT NULL,
    `reportedById` VARCHAR(191) NOT NULL,
    `reportedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `category` ENUM('FUEL_SUPPLY_SHORTAGE', 'TEMPORARY_STATION_CLOSURE', 'FUEL_TYPE_UNAVAILABLE', 'DISTRIBUTION_INTERRUPTION', 'TECHNICAL_STATION_PROBLEM', 'OTHER') NOT NULL,
    `status` ENUM('REPORTED', 'UNDER_REVIEW', 'CONFIRMED', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'REPORTED',
    `estimatedAvailable` DECIMAL(10, 2) NULL,
    `estimatedShortage` DECIMAL(10, 2) NULL,
    `description` TEXT NOT NULL,
    `notes` TEXT NULL,
    `resolvedAt` DATETIME(3) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewRemarks` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `fuel_shortages_fuelStationId_idx`(`fuelStationId`),
    INDEX `fuel_shortages_fuelTypeId_idx`(`fuelTypeId`),
    INDEX `fuel_shortages_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_officeId_fkey` FOREIGN KEY (`officeId`) REFERENCES `offices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_fuelStationId_fkey` FOREIGN KEY (`fuelStationId`) REFERENCES `fuel_stations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `kebeles` ADD CONSTRAINT `kebeles_subCityId_fkey` FOREIGN KEY (`subCityId`) REFERENCES `sub_cities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `kebeles` ADD CONSTRAINT `kebeles_locationId_fkey` FOREIGN KEY (`locationId`) REFERENCES `locations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `farmers` ADD CONSTRAINT `farmers_kebeleId_fkey` FOREIGN KEY (`kebeleId`) REFERENCES `kebeles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `farmers` ADD CONSTRAINT `farmers_subCityId_fkey` FOREIGN KEY (`subCityId`) REFERENCES `sub_cities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `farmer_irrigation_profiles` ADD CONSTRAINT `farmer_irrigation_profiles_farmerId_fkey` FOREIGN KEY (`farmerId`) REFERENCES `farmers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `farmer_cards` ADD CONSTRAINT `farmer_cards_farmerId_fkey` FOREIGN KEY (`farmerId`) REFERENCES `farmers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `monthly_allocations` ADD CONSTRAINT `monthly_allocations_farmerId_fkey` FOREIGN KEY (`farmerId`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `monthly_allocations` ADD CONSTRAINT `monthly_allocations_fuelTypeId_fkey` FOREIGN KEY (`fuelTypeId`) REFERENCES `fuel_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_requests` ADD CONSTRAINT `fuel_requests_submittedById_fkey` FOREIGN KEY (`submittedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_requests` ADD CONSTRAINT `fuel_requests_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_request_history` ADD CONSTRAINT `fuel_request_history_fuelRequestId_fkey` FOREIGN KEY (`fuelRequestId`) REFERENCES `fuel_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_request_history` ADD CONSTRAINT `fuel_request_history_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_request_items` ADD CONSTRAINT `fuel_request_items_fuelRequestId_fkey` FOREIGN KEY (`fuelRequestId`) REFERENCES `fuel_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_request_items` ADD CONSTRAINT `fuel_request_items_farmerId_fkey` FOREIGN KEY (`farmerId`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_request_items` ADD CONSTRAINT `fuel_request_items_fuelTypeId_fkey` FOREIGN KEY (`fuelTypeId`) REFERENCES `fuel_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_authorizations` ADD CONSTRAINT `fuel_authorizations_fuelRequestId_fkey` FOREIGN KEY (`fuelRequestId`) REFERENCES `fuel_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_authorizations` ADD CONSTRAINT `fuel_authorizations_fuelRequestItemId_fkey` FOREIGN KEY (`fuelRequestItemId`) REFERENCES `fuel_request_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_authorizations` ADD CONSTRAINT `fuel_authorizations_farmerId_fkey` FOREIGN KEY (`farmerId`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_authorizations` ADD CONSTRAINT `fuel_authorizations_fuelTypeId_fkey` FOREIGN KEY (`fuelTypeId`) REFERENCES `fuel_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `station_assignments` ADD CONSTRAINT `station_assignments_fuelAuthorizationId_fkey` FOREIGN KEY (`fuelAuthorizationId`) REFERENCES `fuel_authorizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `station_assignments` ADD CONSTRAINT `station_assignments_fuelStationId_fkey` FOREIGN KEY (`fuelStationId`) REFERENCES `fuel_stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `station_assignments` ADD CONSTRAINT `station_assignments_assignedById_fkey` FOREIGN KEY (`assignedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `station_sub_city_assignments` ADD CONSTRAINT `station_sub_city_assignments_subCityId_fkey` FOREIGN KEY (`subCityId`) REFERENCES `sub_cities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `station_sub_city_assignments` ADD CONSTRAINT `station_sub_city_assignments_fuelStationId_fkey` FOREIGN KEY (`fuelStationId`) REFERENCES `fuel_stations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `station_sub_city_assignments` ADD CONSTRAINT `station_sub_city_assignments_assignedById_fkey` FOREIGN KEY (`assignedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_transactions` ADD CONSTRAINT `fuel_transactions_fuelStationId_fkey` FOREIGN KEY (`fuelStationId`) REFERENCES `fuel_stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_transactions` ADD CONSTRAINT `fuel_transactions_operatorId_fkey` FOREIGN KEY (`operatorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_transactions` ADD CONSTRAINT `fuel_transactions_farmerId_fkey` FOREIGN KEY (`farmerId`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_transactions` ADD CONSTRAINT `fuel_transactions_fuelAuthorizationId_fkey` FOREIGN KEY (`fuelAuthorizationId`) REFERENCES `fuel_authorizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_transactions` ADD CONSTRAINT `fuel_transactions_fuelTypeId_fkey` FOREIGN KEY (`fuelTypeId`) REFERENCES `fuel_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `verification_logs` ADD CONSTRAINT `verification_logs_fuelStationId_fkey` FOREIGN KEY (`fuelStationId`) REFERENCES `fuel_stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `verification_logs` ADD CONSTRAINT `verification_logs_operatorId_fkey` FOREIGN KEY (`operatorId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `verification_logs` ADD CONSTRAINT `verification_logs_farmerId_fkey` FOREIGN KEY (`farmerId`) REFERENCES `farmers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_shortages` ADD CONSTRAINT `fuel_shortages_fuelStationId_fkey` FOREIGN KEY (`fuelStationId`) REFERENCES `fuel_stations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_shortages` ADD CONSTRAINT `fuel_shortages_fuelTypeId_fkey` FOREIGN KEY (`fuelTypeId`) REFERENCES `fuel_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_shortages` ADD CONSTRAINT `fuel_shortages_reportedById_fkey` FOREIGN KEY (`reportedById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fuel_shortages` ADD CONSTRAINT `fuel_shortages_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

