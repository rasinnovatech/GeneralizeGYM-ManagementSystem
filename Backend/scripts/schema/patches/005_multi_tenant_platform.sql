-- Multi-tenant platform layer (phase A). Run ONCE on an existing database.
-- Existing data becomes the default gym; nothing is deleted.

CREATE TABLE IF NOT EXISTS `gyms` (
  `id`          VARCHAR(36)  NOT NULL,
  `code`        VARCHAR(20)  NOT NULL,
  `name`        VARCHAR(150) NOT NULL,
  `owner_name`  VARCHAR(100) NOT NULL,
  `phone`       VARCHAR(20)  DEFAULT NULL,
  `email`       VARCHAR(255) DEFAULT NULL,
  `city`        VARCHAR(80)  DEFAULT NULL,
  `address`     VARCHAR(255) DEFAULT NULL,
  `status`      ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',
  `paid_until`  DATE         DEFAULT NULL,
  `created_at`  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at`  TIMESTAMP    NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_gym_code` (`code`),
  INDEX `idx_gym_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `platform_admins` (
  `id`              VARCHAR(36)  NOT NULL,
  `email`           VARCHAR(255) NOT NULL,
  `full_name`       VARCHAR(100) NOT NULL,
  `password_hash`   VARCHAR(255) NOT NULL,
  `is_active`       TINYINT(1)   NOT NULL DEFAULT 1,
  `failed_attempts` TINYINT      NOT NULL DEFAULT 0,
  `locked_until`    TIMESTAMP    NULL DEFAULT NULL,
  `created_at`      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_platform_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_access_keys` (
  `id`                 VARCHAR(36) NOT NULL,
  `gym_id`             VARCHAR(36) NOT NULL,
  `user_id`            VARCHAR(36) NOT NULL,
  `key_hash`           CHAR(64)    NOT NULL,
  `status`             ENUM('issued','active','expired','revoked') NOT NULL DEFAULT 'issued',
  `issued_by`          VARCHAR(36) NOT NULL,
  `issued_at`          TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `use_by`             TIMESTAMP   NOT NULL,
  `activated_at`       TIMESTAMP   NULL DEFAULT NULL,
  `session_expires_at` TIMESTAMP   NULL DEFAULT NULL,
  `ended_at`           TIMESTAMP   NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_key_hash` (`key_hash`),
  INDEX `idx_key_user` (`user_id`, `status`),
  INDEX `idx_key_gym` (`gym_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `gyms` (`id`, `code`, `name`, `owner_name`, `status`)
VALUES ('default-gym', 'MAIN', 'Main Gym', 'Owner', 'active');

ALTER TABLE `users` ADD COLUMN `gym_id` VARCHAR(36) NOT NULL DEFAULT 'default-gym';
ALTER TABLE `users` ADD INDEX `idx_users_gym` (`gym_id`, `role`);
