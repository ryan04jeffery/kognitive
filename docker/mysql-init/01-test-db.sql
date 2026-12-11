-- Separate database used by integration tests so they never touch dev data.
CREATE DATABASE IF NOT EXISTS auction_house_test;
