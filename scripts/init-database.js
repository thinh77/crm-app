const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');

const rootDir = path.join(__dirname, '..');
const initSqlPath = path.join(rootDir, 'database/init.sql');

function createPoolConfig(env = process.env) {
    return {
        user: env.PGUSER || 'postgres',
        host: env.PGHOST || 'localhost',
        database: env.PGDATABASE || 'crm_db',
        password: env.PGPASSWORD || 'Dientoan@6421',
        port: Number(env.PGPORT || 5433)
    };
}

async function initDatabase({ pool, sqlPath = initSqlPath, logger = console } = {}) {
    let client;
    let transactionStarted = false;

    try {
        const sql = await fs.readFile(sqlPath, 'utf8');
        client = await pool.connect();
        await client.query('BEGIN');
        transactionStarted = true;
        await client.query(sql);
        await client.query('COMMIT');
        logger.log('Database initialized successfully.');
    } catch (error) {
        if (client && transactionStarted) {
            await client.query('ROLLBACK');
        }
        logger.error(`Database initialization failed: ${error.message}`);
        throw error;
    } finally {
        if (client) {
            client.release();
        }
        if (pool) {
            await pool.end();
        }
    }
}

if (require.main === module) {
    const pool = new Pool(createPoolConfig());
    initDatabase({ pool }).catch(() => {
        process.exitCode = 1;
    });
}

module.exports = {
    createPoolConfig,
    initDatabase
};
