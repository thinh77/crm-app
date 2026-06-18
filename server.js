const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const createDashboardRouter = require('./routes/dashboard');
const createKhachHangRouter = require('./routes/khachHang');
const { importWorkbook } = require('./services/customerImport');

const app = express();
const PORT = 3000;

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));

// ==================== CẤU HÌNH DATABASE ====================
const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'crm_db',
    password: 'Dientoan@6421',
    port: 5433,
});

pool.connect()
    .then(() => console.log('✅ Kết nối PostgreSQL thành công!'))
    .catch(err => console.error('❌ Lỗi kết nối DB:', err));

app.use(createDashboardRouter({ pool }));

// ==================== 1. DASHBOARD ====================

app.use(createKhachHangRouter({ pool }));

// NOTE: /export-excel route removed per UI simplification request.

app.use('/chuc-vu', (req, res) => {
    res.status(404).send('Trang quan ly chuc vu da duoc go bo');
});

app.get('/chuc-vu', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM chuc_vu ORDER BY id ASC');
        res.render('chuc-vu', {
            listChucVu: result.rows,
            thongBao: req.query.msg || null
        });
    } catch (err) {
        console.error('Lỗi trang chức vụ:', err);
        res.status(500).send('Lỗi: ' + err.message);
    }
});

// Thêm mới
app.post('/chuc-vu/add', async (req, res) => {
    const { ten_chuc_vu } = req.body;
    try {
        await pool.query(
            'INSERT INTO chuc_vu (ten_chuc_vu) VALUES ($1)',
            [ten_chuc_vu.trim()]
        );
        res.redirect('/chuc-vu?msg=Đã thêm chức vụ mới thành công!');
    } catch (err) {
        console.error('Lỗi thêm chức vụ:', err);
        res.status(500).send('Lỗi: ' + err.message);
    }
});

// Cập nhật
app.post('/chuc-vu/update', async (req, res) => {
    const { id, ten_chuc_vu } = req.body;
    try {
        await pool.query(
            'UPDATE chuc_vu SET ten_chuc_vu = $1 WHERE id = $2',
            [ten_chuc_vu.trim(), id]
        );
        res.redirect('/chuc-vu?msg=Đã cập nhật chức vụ thành công!');
    } catch (err) {
        console.error('Lỗi cập nhật chức vụ:', err);
        res.status(500).send('Lỗi: ' + err.message);
    }
});

// Xóa
app.get('/chuc-vu/delete/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM chuc_vu WHERE id = $1', [req.params.id]);
        res.redirect('/chuc-vu?msg=Đã xóa chức vụ thành công!');
    } catch (err) {
        console.error('Lỗi xóa chức vụ:', err);
        res.status(500).send('Lỗi: ' + err.message);
    }
});

// ==================== IMPORT EXCEL ====================
const multer = require('multer');
const upload = multer({ 
    storage: multer.memoryStorage(),
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
            file.mimetype === 'application/vnd.ms-excel') {
            cb(null, true);
        } else {
            cb(new Error('Chỉ chấp nhận file Excel (.xlsx, .xls)'));
        }
    }
});
app.post('/import-excel', upload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Vui lòng chọn file Excel!' });
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const results = await importWorkbook({ buffer: req.file.buffer, client });
        await client.query('COMMIT');
        res.json(results);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 CRM đang chạy tại: http://localhost:${PORT}`);
});
