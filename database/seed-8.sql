INSERT INTO vuln_users (id, username, email, password, role) VALUES
    (1, 'admin', 'admin@example.com', 'Admin@123!', 'admin'),
    (2, 'ahmed', 'ahmed@example.com', 'Ahmed@123!', 'customer'),
    (3, 'sarah', 'sarah@example.com', 'Sarah@123!', 'customer'),
    (4, 'yasmine', 'yasmine@example.com', 'Yasmine@123!', 'customer'),
    (5, 'amine', 'amine@example.com', 'Amine@123!', 'customer'),
    (6, 'sofiane', 'sofiane@example.com', 'Sofiane@123!', 'customer'),
    (7, 'ines', 'ines@example.com', 'Ines@123!', 'customer');

INSERT INTO users (id, username, email, password_hash, role) VALUES
    (1, 'admin', 'admin@example.com', '$argon2id$v=19$m=65536,t=4,p=1$dnNPLkdhV20uUGFPYkUwWA$CWsoF4CbQvSMhFJgAgKRE0KrQ4B/vfw9vBGbFPHWrCE', 'admin'),
    (2, 'ahmed', 'ahmed@example.com', '$argon2id$v=19$m=65536,t=4,p=1$REEwTmNremIvSDZTTVR2MA$lcxlYFP+zPiG470YH4y25878gFIG1oPgGQ/pmAhCDRA', 'customer'),
    (3, 'sarah', 'sarah@example.com', '$argon2id$v=19$m=65536,t=4,p=1$RzJhR1lGR1FuZE9pWEIuTg$nF4c26LmU4cRW2MiGd/kS6J9sLKhmITctNtAhaOpruY', 'customer'),
    (4, 'yasmine', 'yasmine@example.com', '$argon2id$v=19$m=65536,t=4,p=1$V2ZvMmlDcUNKRllReXFGaA$bJVsa31LFu3skZsi/VWheCpEoJxDUjEi7/teTlvl1pk', 'customer'),
    (5, 'amine', 'amine@example.com', '$argon2id$v=19$m=65536,t=4,p=1$OWouWC5kcVltcjRUdEhQTw$dan0ldKBohAw9ePJaMnG1VWS7/yH+xC+WbKT3HZmAOM', 'customer'),
    (6, 'sofiane', 'sofiane@example.com', '$argon2id$v=19$m=65536,t=4,p=1$S3JvZ29KMWxEUllNcGJxZQ$hHFLukmghveDuws1bNo9cVCQ0UqTW8argou9hUQR7iI', 'customer'),
    (7, 'ines', 'ines@example.com', '$argon2id$v=19$m=65536,t=4,p=1$aEdyNnc1VVRXUTZQSFNoVQ$NEpwV+EZu69YwslyQHJmeIArGTlTUUpfSOFwPf+d+t8', 'customer');

INSERT INTO accounts (id, user_id, account_number, balance, type) VALUES
    (1, 1, 'LAB-ADMIN-FUNDING', 1000000.00, 'checking'),
    (2, 2, 'LAB100002000135', 125000.00, 'checking'),
    (3, 2, 'LAB200002000227', 450000.00, 'savings'),
    (4, 3, 'LAB100003000302', 87500.00, 'checking'),
    (5, 3, 'LAB200003000491', 320000.00, 'savings'),
    (6, 4, 'LAB100004000566', 190000.00, 'checking'),
    (7, 4, 'LAB200004000658', 430000.00, 'savings'),
    (8, 5, 'LAB100005000733', 45000.00, 'checking'),
    (9, 5, 'LAB200005000825', 180000.00, 'savings'),
    (10, 6, 'LAB100006000997', 67500.00, 'checking'),
    (11, 6, 'LAB200006001089', 750000.00, 'savings'),
    (12, 7, 'LAB100007001164', 22500.00, 'checking'),
    (13, 7, 'LAB200007001256', 80000.00, 'savings');

INSERT INTO transactions (sender_id, receiver_id, amount, description, created_at) VALUES
    (2, 4, 5000.00, 'Virement personnel', '2026-11-01 09:30:00'),
    (4, 5, 25000.00, 'Épargne mensuelle', '2026-11-03 10:00:00'),
    (6, 8, 15000.00, 'Paiement de prestation', '2026-11-05 11:20:00'),
    (10, 2, 7500.00, 'Remboursement de prêt', '2026-11-07 08:50:00'),
    (8, 9, 10000.00, 'Épargne mensuelle', '2026-11-09 17:00:00'),
    (12, 13, 5000.00, 'Dépôt sur compte épargne', '2026-11-16 09:25:00');
