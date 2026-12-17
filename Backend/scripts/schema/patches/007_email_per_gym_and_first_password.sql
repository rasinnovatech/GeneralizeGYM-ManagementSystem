-- Run ONCE, after 006. Run each statement on its own (the TiDB SQL editor ignores pasted batches). Deletes nothing.
-- 1) An email only has to be unique inside one gym, so the same person can join two gyms.
-- 2) New gym admins must replace their temporary password on first login.

ALTER TABLE `users` ADD COLUMN `must_change_password` TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE `users` DROP INDEX `uq_email`;
ALTER TABLE `users` ADD UNIQUE KEY `uq_users_gym_email` (`gym_id`, `email`);
