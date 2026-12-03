-- POC: daily attendance, expenses, auto-lapse config
INSERT IGNORE INTO `config` (`key`, `value`) VALUES ('lapse_after_days', '60');

CREATE TABLE IF NOT EXISTS `gym_attendance` (
  `id`         VARCHAR(36)  NOT NULL,
  `member_id`  VARCHAR(36)  NOT NULL,
  `visit_date` DATE         NOT NULL,
  `checked_in_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `recorded_by` VARCHAR(36) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_attendance_member_day` (`member_id`, `visit_date`),
  INDEX `idx_attendance_date` (`visit_date`),
  CONSTRAINT `fk_attendance_member` FOREIGN KEY (`member_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expenses` (
  `id`         VARCHAR(36)   NOT NULL,
  `category`   ENUM('salary','rent','utilities','equipment','maintenance','other') NOT NULL DEFAULT 'other',
  `amount`     DECIMAL(10,2) NOT NULL,
  `spent_on`   DATE          NOT NULL,
  `note`       VARCHAR(255)  DEFAULT NULL,
  `created_by` VARCHAR(36)   DEFAULT NULL,
  `created_at` TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_expenses_date` (`spent_on`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
