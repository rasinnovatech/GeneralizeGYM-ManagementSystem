-- Multi-tenant data isolation (phase B). Run ONCE, after 005. Deletes nothing.
-- Existing expenses and audit rows belong to the original gym.
-- Everything else is scoped through users.gym_id, which 005 already added.

ALTER TABLE `expenses`   ADD COLUMN `gym_id` VARCHAR(36) NOT NULL DEFAULT 'default-gym';
ALTER TABLE `expenses`   ADD INDEX `idx_expenses_gym` (`gym_id`, `spent_on`);
ALTER TABLE `audit_logs` ADD COLUMN `gym_id` VARCHAR(36) NULL;
ALTER TABLE `audit_logs` ADD INDEX `idx_audit_gym` (`gym_id`, `created_at`);
UPDATE `audit_logs` SET `gym_id` = 'default-gym' WHERE `gym_id` IS NULL;
