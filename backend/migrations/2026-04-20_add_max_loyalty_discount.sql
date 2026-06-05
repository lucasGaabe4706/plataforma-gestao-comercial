ALTER TABLE pricing_settings
ADD COLUMN max_loyalty_discount_percentage DECIMAL(5,4) NOT NULL DEFAULT 0.0400;