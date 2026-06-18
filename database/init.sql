CREATE TABLE IF NOT EXISTS chuc_vu (
    id SERIAL PRIMARY KEY,
    ten_chuc_vu VARCHAR(150) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_chuc_vu_ten_unique
    ON chuc_vu (LOWER(TRIM(ten_chuc_vu)));

CREATE TABLE IF NOT EXISTS khach_hang (
    id SERIAL PRIMARY KEY,
    ma_kh VARCHAR(50),
    ten_khach_hang VARCHAR(255) NOT NULL,
    ngay_thanh_lap DATE,
    can_bo_quan_ly VARCHAR(150),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_khach_hang_ma_kh_unique
    ON khach_hang (LOWER(TRIM(ma_kh)))
    WHERE ma_kh IS NOT NULL AND TRIM(ma_kh) <> '';

CREATE INDEX IF NOT EXISTS idx_khach_hang_ten
    ON khach_hang (ten_khach_hang);

CREATE INDEX IF NOT EXISTS idx_khach_hang_ngay_thanh_lap
    ON khach_hang (ngay_thanh_lap);

CREATE TABLE IF NOT EXISTS vip (
    id SERIAL PRIMARY KEY,
    khach_hang_id INTEGER REFERENCES khach_hang(id) ON DELETE CASCADE,
    chuc_vu_id INTEGER REFERENCES chuc_vu(id) ON DELETE SET NULL,
    ho_ten VARCHAR(150) NOT NULL,
    ngay_sinh DATE,
    so_dien_thoai VARCHAR(20),
    ghi_chu TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_vip_khach_hang_id
    ON vip(khach_hang_id);

CREATE INDEX IF NOT EXISTS idx_vip_chuc_vu_id
    ON vip(chuc_vu_id);

CREATE INDEX IF NOT EXISTS idx_vip_ngay_sinh
    ON vip(ngay_sinh);

INSERT INTO chuc_vu (ten_chuc_vu)
VALUES
    ('Lãnh đạo'),
    ('Kế toán')
ON CONFLICT DO NOTHING;
