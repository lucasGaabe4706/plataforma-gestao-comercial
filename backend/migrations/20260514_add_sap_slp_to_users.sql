ALTER TABLE users
  ADD COLUMN sap_slp_code INT NULL AFTER cargo,
  ADD COLUMN sap_slp_name VARCHAR(150) NULL AFTER sap_slp_code;
