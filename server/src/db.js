import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import sql from 'mssql';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const dbConfig = {
  server: process.env.DB_SERVER || 'localhost',
  port: Number(process.env.DB_PORT || 1433),
  database: process.env.DB_NAME || 'HIS_V3_9',
  user: process.env.DB_USER || '',
  password: process.env.DB_PASSWORD || '',
  connectionTimeout: 15000,
  requestTimeout: 60000,
  pool: {
    max: 6,
    min: 0,
    idleTimeoutMillis: 30000
  },
  options: {
    tdsVersion: process.env.DB_TDS_VERSION || '7_2',
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERT !== 'false',
    enableArithAbort: true
  }
};

let poolPromise = null;

export async function getPool() {
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(dbConfig);
    pool.on('error', (err) => {
      console.error('[DB Pool Error]', err.message);
      poolPromise = null;
    });
    poolPromise = pool.connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

export async function closePool() {
  if (poolPromise) {
    try {
      const pool = await poolPromise;
      await pool.close();
    } catch {
      // ignore close errors
    } finally {
      poolPromise = null;
    }
  }
}

export async function getHealthInfo() {
  const pool = await getPool();
  const res = await pool.request().query(`
    SELECT
      @@VERSION AS sqlVersion,
      DB_NAME() AS dbName,
      (SELECT MIN(d) FROM (
        SELECT MIN(generatedTime) AS d FROM dbo.qWaitingTokens WITH (NOLOCK) WHERE CalledStatus = 2 AND HospNo > 0 AND Canceled_Date IS NULL
        UNION ALL
        SELECT MIN(ConsultDate) AS d FROM dbo.CaseDetail WITH (NOLOCK) WHERE HospNo > 0
      ) x) AS minConsultDate,
      (SELECT MAX(d) FROM (
        SELECT MAX(CASE WHEN generatedTime <= DATEADD(DAY, 1, GETDATE()) THEN generatedTime ELSE NULL END) AS d FROM dbo.qWaitingTokens WITH (NOLOCK) WHERE CalledStatus = 2 AND HospNo > 0 AND Canceled_Date IS NULL
        UNION ALL
        SELECT MAX(CASE WHEN ConsultDate <= DATEADD(DAY, 1, GETDATE()) THEN ConsultDate ELSE NULL END) AS d FROM dbo.CaseDetail WITH (NOLOCK) WHERE HospNo > 0
      ) y) AS maxConsultDate,
      (SELECT COUNT(*) FROM dbo.CaseDetail WITH (NOLOCK)) AS totalCases,
      (SELECT MAX(CASE WHEN AdmitDate <= DATEADD(DAY, 1, GETDATE()) THEN AdmitDate ELSE NULL END)
       FROM dbo.tblIPDAdmission WITH (NOLOCK)) AS maxAdmitDate,
      (SELECT COUNT(*) FROM dbo.tblIPDAdmission WITH (NOLOCK)) AS totalAdmissions
  `);
  const row = res.recordset[0] || {};
  const yearsRes = await pool.request().query(`
    SELECT Yr FROM (
      SELECT DISTINCT YEAR(generatedTime) AS Yr
      FROM dbo.qWaitingTokens WITH (NOLOCK)
      WHERE CalledStatus = 2 AND HospNo > 0 AND Canceled_Date IS NULL AND generatedTime IS NOT NULL
      UNION
      SELECT DISTINCT YEAR(ConsultDate) AS Yr
      FROM dbo.CaseDetail WITH (NOLOCK)
      WHERE HospNo > 0 AND ConsultDate IS NOT NULL
    ) u
    WHERE Yr >= 2005 AND Yr <= YEAR(GETDATE())
    ORDER BY Yr DESC
  `);
  const ipdYearsRes = await pool.request().query(`
    SELECT DISTINCT YEAR(AdmitDate) AS Yr
    FROM dbo.tblIPDAdmission WITH (NOLOCK)
    WHERE AdmitDate IS NOT NULL AND YEAR(AdmitDate) >= 2005 AND YEAR(AdmitDate) <= YEAR(GETDATE())
    ORDER BY Yr DESC
  `);
  return {
    connected: true,
    server: dbConfig.server,
    port: dbConfig.port,
    database: row.dbName || dbConfig.database,
    sqlVersion: String(row.sqlVersion || '').split('\n')[0].trim(),
    minConsultDate: row.minConsultDate,
    maxConsultDate: row.maxConsultDate,
    totalCases: Number(row.totalCases || 0),
    availableYears: yearsRes.recordset.map((r) => Number(r.Yr)).filter(Boolean),
    maxAdmitDate: row.maxAdmitDate,
    totalAdmissions: Number(row.totalAdmissions || 0),
    ipdAvailableYears: ipdYearsRes.recordset.map((r) => Number(r.Yr)).filter(Boolean)
  };
}

export { sql };
