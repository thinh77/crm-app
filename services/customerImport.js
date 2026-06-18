const ExcelJS = require('exceljs');

function parseExcelDate(val) {
    if (!val) return null;
    if (typeof val === 'number') {
        const date = new Date((val - 25569) * 86400 * 1000);
        return date.toISOString().split('T')[0];
    }

    const str = String(val).trim();
    if (str.includes('/')) {
        const parts = str.split('/');
        if (parts.length === 3 && parts[2].length === 4) {
            return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
    }

    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.substring(0, 10);
    return null;
}

function normalizeExcelText(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
}

function buildHeaderMap(headerRow) {
    const headers = {};
    headerRow.eachCell((cell, col) => {
        headers[String(cell.value || '').trim().toLowerCase()] = col;
    });
    return headers;
}

function getCellByKey(headers, row, ...keys) {
    for (const key of keys) {
        for (const [header, col] of Object.entries(headers)) {
            if (normalizeExcelText(header).includes(normalizeExcelText(key))) {
                const value = row.getCell(col).value;
                return value != null ? String(value).trim() : null;
            }
        }
    }
    return null;
}

function getDateByKey(headers, row, ...keys) {
    for (const key of keys) {
        for (const [header, col] of Object.entries(headers)) {
            if (normalizeExcelText(header).includes(normalizeExcelText(key))) {
                return parseExcelDate(row.getCell(col).value);
            }
        }
    }
    return null;
}

async function importWorkbook({ buffer, client }) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    const sheet = workbook.worksheets[0];
    if (!sheet) {
        throw new Error('File Excel khong co worksheet.');
    }

    const results = { success: true, them_moi: 0, cap_nhat: 0, loi: 0, chi_tiet: [] };
    const headers = buildHeaderMap(sheet.getRow(1));

    const cvRes = await client.query('SELECT id, ten_chuc_vu FROM chuc_vu');
    const cvMap = {};
    cvRes.rows.forEach(cv => {
        cvMap[String(cv.ten_chuc_vu || '').toLowerCase().trim()] = cv.id;
    });

    function findCV(ten) {
        if (!ten) return null;
        const normalized = ten.toLowerCase().trim();
        if (cvMap[normalized]) return cvMap[normalized];

        for (const [name, id] of Object.entries(cvMap)) {
            if (normalized.includes(name) || name.includes(normalized)) {
                return id;
            }
        }

        return null;
    }

    async function findOrCreateCV(keys, fallbackName) {
        for (const key of keys) {
            const existingId = findCV(key);
            if (existingId) return existingId;
        }

        const existing = await client.query(
            'SELECT id FROM chuc_vu WHERE LOWER(TRIM(ten_chuc_vu)) = LOWER(TRIM($1)) LIMIT 1',
            [fallbackName]
        );
        if (existing.rows[0]) {
            const id = existing.rows[0].id;
            cvMap[fallbackName.toLowerCase().trim()] = id;
            return id;
        }

        const inserted = await client.query(
            'INSERT INTO chuc_vu (ten_chuc_vu) VALUES ($1) RETURNING id',
            [fallbackName]
        );
        const id = inserted.rows[0].id;
        cvMap[fallbackName.toLowerCase().trim()] = id;
        return id;
    }

    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
        const row = sheet.getRow(rowNumber);
        const maKH = getCellByKey(headers, row, 'mã kh', 'ma kh', 'makh');
        if (!maKH) continue;

        const tenKH = getCellByKey(headers, row, 'tên đơn vị', 'ten don vi', 'tên kh', 'ten kh', 'tên khách', 'tenkh');
        const ngayTL = getDateByKey(headers, row, 'ngày thành lập', 'ngay thanh lap', 'thành lập', 'thanh lap', 'ngày tl');
        const tenLD = getCellByKey(headers, row, 'họ tên lãnh đạo', 'ho ten lanh dao', 'tên lãnh đạo', 'ten lanh dao', 'lãnh đạo');
        const ngaySinhLD = getDateByKey(headers, row, 'sinh nhật lãnh đạo', 'sinh nhat lanh dao', 'sinh lãnh', 'sinh lanh');
        const sdtLD = getCellByKey(headers, row, 'số điện thoại lãnh đạo', 'so dien thoai lanh dao', 'điện thoại lãnh', 'thoai lanh', 'sdt lanh');
        const tenKT = getCellByKey(headers, row, 'họ tên kế toán', 'ho ten ke toan', 'tên kế toán', 'ten ke toan', 'kế toán');
        const ngaySinhKT = getDateByKey(headers, row, 'sinh nhật kế toán', 'sinh nhat ke toan', 'sinh kế', 'sinh ke');
        const sdtKT = getCellByKey(headers, row, 'số điện thoại kế toán', 'so dien thoai ke toan', 'điện thoại kế', 'thoai ke', 'sdt ke');
        const tenCBQL = getCellByKey(headers, row, 'cán bộ quản lý', 'can bo quan ly');

        try {
            const existKH = await client.query('SELECT id FROM khach_hang WHERE ma_kh=$1', [maKH]);
            let khId;

            if (existKH.rows.length > 0) {
                khId = existKH.rows[0].id;
                await client.query(
                    'UPDATE khach_hang SET ten_khach_hang=$1, ngay_thanh_lap=$2, can_bo_quan_ly=$3 WHERE id=$4',
                    [tenKH, ngayTL, tenCBQL || null, khId]
                );
                await client.query('DELETE FROM vip WHERE khach_hang_id=$1', [khId]);
                results.cap_nhat += 1;
            } else {
                const inserted = await client.query(
                    'INSERT INTO khach_hang (ma_kh, ten_khach_hang, ngay_thanh_lap, can_bo_quan_ly) VALUES ($1,$2,$3,$4) RETURNING id',
                    [maKH, tenKH, ngayTL, tenCBQL || null]
                );
                khId = inserted.rows[0].id;
                results.them_moi += 1;
            }

            const vipList = [
                { ten: tenLD, ngay: ngaySinhLD, sdt: sdtLD, cvKey: ['lãnh đạo'] },
                { ten: tenKT, ngay: ngaySinhKT, sdt: sdtKT, cvKey: ['kế toán'] }
            ];
            const fallbackRoles = ['Lãnh đạo', 'Kế toán'];

            for (const [vipIndex, vip] of vipList.entries()) {
                if (!vip.ten) continue;
                const cvId = await findOrCreateCV(vip.cvKey, fallbackRoles[vipIndex]);
                await client.query(
                    'INSERT INTO vip (khach_hang_id, chuc_vu_id, ho_ten, ngay_sinh, so_dien_thoai) VALUES ($1,$2,$3,$4,$5)',
                    [khId, cvId, vip.ten, vip.ngay, vip.sdt]
                );
            }

            results.chi_tiet.push({
                dong: rowNumber,
                maKH,
                tenKH,
                trang_thai: existKH.rows.length > 0 ? 'Cập nhật' : 'Thêm mới'
            });
        } catch (error) {
            results.loi += 1;
            results.chi_tiet.push({
                dong: rowNumber,
                maKH,
                tenKH,
                trang_thai: 'Lỗi',
                loi: error.message
            });
        }
    }

    return results;
}

module.exports = {
    importWorkbook,
    normalizeExcelText,
    parseExcelDate
};
