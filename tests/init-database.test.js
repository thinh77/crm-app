const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const rootDir = path.join(__dirname, '..');

function readProjectFile(relativePath) {
    return fs.readFileSync(path.join(rootDir, relativePath), 'utf8');
}

test('database init sql creates only the tables and columns used by the current CRM app', () => {
    const sql = readProjectFile('database/init.sql');

    [
        'CREATE TABLE IF NOT EXISTS chuc_vu',
        'CREATE TABLE IF NOT EXISTS khach_hang',
        'CREATE TABLE IF NOT EXISTS vip',
        'ten_chuc_vu',
        'ma_kh',
        'ten_khach_hang',
        'ngay_thanh_lap',
        'can_bo_quan_ly',
        'khach_hang_id',
        'chuc_vu_id',
        'ho_ten',
        'ngay_sinh',
        'so_dien_thoai',
        'ghi_chu'
    ].forEach(fragment => {
        assert.match(sql, new RegExp(fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    });

    [
        'CREATE TABLE IF NOT EXISTS users',
        'CREATE TABLE IF NOT EXISTS lich_su_cham_soc',
        'CREATE TABLE IF NOT EXISTS can_bo_quan_ly',
        'can_bo_quan_ly_id',
        'ngay_lien_he',
        'noi_dung',
        'qua_tang',
        'nguoi_phu_trach',
        'password_hash'
    ].forEach(fragment => {
        assert.doesNotMatch(sql, new RegExp(fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    });
});

test('database init sql is idempotent and seeds required default roles', () => {
    const sql = readProjectFile('database/init.sql');

    assert.match(sql, /CREATE\s+UNIQUE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+idx_khach_hang_ma_kh_unique/i);
    assert.match(sql, /CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+idx_vip_khach_hang_id/i);
    assert.match(sql, /CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+idx_vip_ngay_sinh/i);
    assert.match(sql, /ON\s+CONFLICT\s+DO\s+NOTHING/i);
    assert.match(sql, /Lãnh đạo/);
    assert.match(sql, /Kế toán/);
});

test('init database runner executes the sql file and package exposes init-db script', () => {
    const runner = readProjectFile('scripts/init-database.js');
    const packageJson = JSON.parse(readProjectFile('package.json'));

    assert.match(runner, /database\/init\.sql/);
    assert.match(runner, /new Pool/);
    assert.match(runner, /BEGIN/);
    assert.match(runner, /COMMIT/);
    assert.match(runner, /ROLLBACK/);
    assert.equal(packageJson.scripts['init-db'], 'node scripts/init-database.js');
});

test('init database runner reports connection errors through the caller', async () => {
    const { initDatabase } = require('../scripts/init-database');
    const logs = [];
    const fakePool = {
        async connect() {
            throw new Error('connect failed');
        },
        async end() {
            logs.push('pool ended');
        }
    };

    await assert.rejects(
        initDatabase({
            pool: fakePool,
            sqlPath: path.join(rootDir, 'database/init.sql'),
            logger: { log() {}, error(message) { logs.push(message); } }
        }),
        /connect failed/
    );

    assert.deepEqual(logs, ['Database initialization failed: connect failed', 'pool ended']);
});
