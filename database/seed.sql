INSERT INTO vulnerable_users (id, username, email, role, password) VALUES
    (1, 'admin', 'admin@example.com', 'admin', 'Admin@123!'),
    (2, 'ahmed', 'ahmed@example.com', 'customer', 'Ahmed@123!'),
    (3, 'sarah', 'sarah@example.com', 'customer', 'Sarah@123!'),
    (4, 'yasmine', 'yasmine@example.com', 'customer', 'Yasmine@123!'),
    (5, 'amine', 'amine@example.com', 'customer', 'Amine@123!'),
    (6, 'sofiane', 'sofiane@example.com', 'customer', 'Sofiane@123!'),
    (7, 'ines', 'ines@example.com', 'customer', 'Ines@123!');

INSERT INTO users (id, username, email, role, password_hash) VALUES
    (1, 'admin', 'admin@example.com', 'admin','$argon2id$v=19$m=65536,t=4,p=1$dnNPLkdhV20uUGFPYkUwWA$CWsoF4CbQvSMhFJgAgKRE0KrQ4B/vfw9vBGbFPHWrCE'),
    (2, 'ahmed', 'ahmed@example.com', 'customer', '$argon2id$v=19$m=65536,t=4,p=1$REEwTmNremIvSDZTTVR2MA$lcxlYFP+zPiG470YH4y25878gFIG1oPgGQ/pmAhCDRA'),
    (3, 'sarah', 'sarah@example.com', 'customer', '$argon2id$v=19$m=65536,t=4,p=1$RzJhR1lGR1FuZE9pWEIuTg$nF4c26LmU4cRW2MiGd/kS6J9sLKhmITctNtAhaOpruY'),
    (4, 'yasmine', 'yasmine@example.com', 'customer', '$argon2id$v=19$m=65536,t=4,p=1$V2ZvMmlDcUNKRllReXFGaA$bJVsa31LFu3skZsi/VWheCpEoJxDUjEi7/teTlvl1pk'),
    (5, 'amine', 'amine@example.com', 'customer', '$argon2id$v=19$m=65536,t=4,p=1$OWouWC5kcVltcjRUdEhQTw$dan0ldKBohAw9ePJaMnG1VWS7/yH+xC+WbKT3HZmAOM'),
    (6, 'sofiane', 'sofiane@example.com', 'customer', '$argon2id$v=19$m=65536,t=4,p=1$S3JvZ29KMWxEUllNcGJxZQ$hHFLukmghveDuws1bNo9cVCQ0UqTW8argou9hUQR7iI'),
    (7, 'ines', 'ines@example.com', 'customer', '$argon2id$v=19$m=65536,t=4,p=1$aEdyNnc1VVRXUTZQSFNoVQ$NEpwV+EZu69YwslyQHJmeIArGTlTUUpfSOFwPf+d+t8');

INSERT INTO accounts (id, user_id, account_number, balance, type) VALUES
    (1, 2, 'LAB100002000135', 125000.00, 'checking'),
    (2, 2, 'LAB200002000227', 450000.00, 'savings'),
    (3, 3, 'LAB100003000302', 87500.00, 'checking'),
    (4, 3, 'LAB200003000491', 320000.00, 'savings'),
    (5, 4, 'LAB100004000566', 190000.00, 'checking'),
    (6, 4, 'LAB200004000658', 430000.00, 'savings'),
    (7, 5, 'LAB100005000733', 45000.00, 'checking'),
    (8, 5, 'LAB200005000825', 180000.00, 'savings'),
    (9, 6, 'LAB100006000997', 67500.00, 'checking'),
    (10, 6, 'LAB200006001089', 750000.00, 'savings'),
    (11, 7, 'LAB100007001164', 22500.00, 'checking'),
    (12, 7, 'LAB200007001256', 80000.00, 'savings');

INSERT INTO transactions (id, sender_id, receiver_id, amount, description, created_at) VALUES
    (1, 1, 3, 5000.00, 'Virement personnel', '2026-11-01 09:30:00'),
    (2, 5, 7, 15000.00, 'Paiement de prestation', '2026-11-02 14:15:00'),
    (3, 3, 4, 25000.00, 'Épargne mensuelle', '2026-11-03 10:00:00'),
    (4, 9, 1, 7500.00, 'Remboursement de prêt', '2026-11-04 16:45:00'),
    (5, 1, 2, 50000.00, 'Dépôt sur compte épargne', '2026-11-05 11:20:00'),
    (6, 7, 5, 3200.00, 'Remboursement de frais', '2026-11-06 13:10:00'),
    (7, 10, 9, 20000.00, 'Retrait sur compte épargne', '2026-11-07 08:50:00'),
    (8, 5, 3, 12000.00, 'Paiement de matériel informatique', '2026-11-08 15:30:00'),
    (9, 7, 8, 10000.00, 'Épargne mensuelle', '2026-11-09 17:00:00'),
    (10, 3, 1, 2500.00, 'Partage des dépenses', '2026-11-10 12:40:00'),
    (11, 9, 10, 35000.00, 'Dépôt sur compte épargne', '2026-11-11 09:15:00'),
    (12, 2, 1, 18000.00, 'Retrait sur compte épargne', '2026-11-12 14:20:00'),
    (13, 1, 11, 8500.00, 'Règlement de facture', '2026-11-13 10:30:00'),
    (14, 4, 3, 15000.00, 'Retrait sur compte épargne', '2026-11-14 11:45:00'),
    (15, 5, 6, 40000.00, 'Épargne mensuelle', '2026-11-15 16:10:00'),
    (16, 11, 12, 5000.00, 'Dépôt sur compte épargne', '2026-11-16 09:25:00'),
    (17, 9, 5, 28000.00, 'Paiement du loyer', '2026-11-17 14:50:00'),
    (18, 6, 5, 30000.00, 'Retrait sur compte épargne', '2026-11-18 10:15:00'),
    (19, 8, 7, 12500.00, 'Retrait sur compte épargne', '2026-11-19 15:35:00'),
    (20, 12, 11, 7500.00, 'Retrait sur compte épargne', '2026-11-20 11:40:00');
