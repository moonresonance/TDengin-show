import axios from 'axios'

// Build the base URL from connection config
function getBaseUrl(conn) {
    return `http://${conn.host}:${conn.port}`
}

// TDengine v3 taosAdapter uses Basic auth: base64(user:password)
function makeToken(username, password) {
    return btoa(`${username}:${password}`)
}

// Login: generate token locally, then verify with a test query
export async function login(conn) {
    const { username, password } = conn
    const token = makeToken(username, password)
    const url = `${getBaseUrl(conn)}/rest/sql`
    const resp = await axios.post(url, 'SELECT SERVER_VERSION()', {
        headers: {
            Authorization: `Basic ${token}`,
            'Content-Type': 'text/plain',
        },
        timeout: 8000,
    })
    if (resp.data.code !== 0) {
        throw new Error(resp.data.desc || '认证失败，请检查用户名/密码')
    }
    return token
}

// Execute a SQL SELECT query and return the result (throws on failure)
export async function query(conn, sql) {
    const url = `${getBaseUrl(conn)}/rest/sql`
    const resp = await axios.post(url, sql, {
        headers: {
            Authorization: `Basic ${conn.token}`,
            'Content-Type': 'text/plain',
        },
        timeout: 15000,
    })
    if (resp.data.code !== 0) {
        throw new Error(resp.data.desc || `查询失败: ${sql}`)
    }
    return resp.data
}

// Execute a DDL/DML statement (CREATE, DROP, INSERT, ALTER, etc.)
// Returns { success, rows, timing, message, data, column_meta } — never throws
export async function execute(conn, sql) {
    const url = `${getBaseUrl(conn)}/rest/sql`
    const start = Date.now()
    try {
        const resp = await axios.post(url, sql, {
            headers: {
                Authorization: `Basic ${conn.token}`,
                'Content-Type': 'text/plain',
            },
            timeout: 30000,
        })
        const timing = Date.now() - start
        if (resp.data.code !== 0) {
            return { success: false, message: resp.data.desc || '执行失败', timing, rows: 0 }
        }
        return {
            success: true,
            message: resp.data.desc || '执行成功',
            rows: resp.data.rows || 0,
            data: resp.data.data || [],
            column_meta: resp.data.column_meta || [],
            timing,
        }
    } catch (e) {
        const timing = Date.now() - start
        if (e.code === 'ERR_NETWORK' || e.message?.includes('Network Error')) {
            return { success: false, message: '网络错误：无法连接到 TDengine，请检查 taosAdapter 是否运行', timing, rows: 0 }
        }
        return { success: false, message: e.response?.data?.desc || e.message || '未知错误', timing, rows: 0 }
    }
}

// List all databases
export async function getDatabases(conn) {
    const r = await query(conn, 'SHOW DATABASES')
    return (r.data || []).map((row) => ({ name: row[0] }))
}

// List tables in a database
export async function getTables(conn, db) {
    const r = await query(conn, `SHOW ${db}.TABLES`)
    return (r.data || []).map((row) => ({ name: row[0], db }))
}

// Get columns metadata for a table
export async function getColumns(conn, db, table) {
    const r = await query(conn, `DESCRIBE ${db}.${table}`)
    if (!r.column_meta || !r.data) return []
    return r.data.map((row) => ({
        field: row[0],
        type: row[1],
        length: row[2],
        note: row[3],
    }))
}

// Get TDengine server info
export async function getServerInfo(conn) {
    try {
        const r = await query(conn, 'SELECT SERVER_VERSION()')
        return { version: r.data?.[0]?.[0] || 'Unknown' }
    } catch {
        return { version: 'Unknown' }
    }
}
