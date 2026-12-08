-- For databases created before the front-desk fee module (fresh installs get this from init.sql).
-- Run once. If the columns already exist MySQL reports "Duplicate column": nothing to do then.

ALTER TABLE `members`
  ADD COLUMN `father_name`   VARCHAR(100)  DEFAULT NULL,
  ADD COLUMN `address`       VARCHAR(255)  DEFAULT NULL,
  ADD COLUMN `monthly_fee`   DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN `next_due_date` DATE          DEFAULT NULL;

CREATE TABLE IF NOT EXISTS `fee_payments` (
  `id`           VARCHAR(36)   NOT NULL,
  `member_id`    VARCHAR(36)   NOT NULL,
  `amount`       DECIMAL(10,2) NOT NULL,
  `months`       TINYINT       NOT NULL DEFAULT 1,
  `method`       ENUM('cash','jazzcash','easypaisa','bank','card') NOT NULL DEFAULT 'cash',
  `paid_on`      DATE          NOT NULL,
  `period_from`  DATE          DEFAULT NULL,
  `period_to`    DATE          DEFAULT NULL,
  `receipt_no`   VARCHAR(30)   NOT NULL,
  `note`         VARCHAR(255)  DEFAULT NULL,
  `received_by`  VARCHAR(36)   DEFAULT NULL,
  `created_at`   TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_receipt_no` (`receipt_no`),
  INDEX `idx_fee_member` (`member_id`),
  INDEX `idx_fee_paid_on` (`paid_on`),
  CONSTRAINT `fk_fee_member` FOREIGN KEY (`member_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reminder_logs` (
  `id`         VARCHAR(36)  NOT NULL,
  `member_id`  VARCHAR(36)  NOT NULL,
  `due_date`   DATE         NOT NULL,
  `channel`    VARCHAR(20)  NOT NULL DEFAULT 'whatsapp',
  `sent_by`    VARCHAR(36)  DEFAULT NULL,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_rem_member_due` (`member_id`, `due_date`),
  CONSTRAINT `fk_rem_member` FOREIGN KEY (`member_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

