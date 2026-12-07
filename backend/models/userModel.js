const pool = require("../config/db");

let userColumnsCache = null;

const getUserColumns = async () => {
    if (userColumnsCache) return userColumnsCache;

    const result = await pool.query(
        `
        SELECT column_name
        FROM information_schema.columns
        WHERE table_name = 'users'
        `
    );

    const cols = new Set(result.rows.map((r) => r.column_name));

    userColumnsCache = {
        idCol: cols.has("user_id") ? "user_id" : "id",
        hasUserId: cols.has("user_id"),
        hasId: cols.has("id"),
        hasPassword: cols.has("password"),
        hasPasswordHash: cols.has("password_hash"),
        hasRole: cols.has("role")
    };

    return userColumnsCache;
};

// Create new user
const createUser = async (
    name,
    email,
    password,
    role = "USER"
) => {
    const { idCol, hasPassword, hasPasswordHash, hasRole } = await getUserColumns();

    const insertCols = ["name", "email"];
    const values = [name, email];

    if (hasPassword && hasPasswordHash) {
        insertCols.push("password", "password_hash");
        values.push(password, password);
    } else if (hasPasswordHash) {
        insertCols.push("password_hash");
        values.push(password);
    } else {
        insertCols.push("password");
        values.push(password);
    }

    if (hasRole) {
        insertCols.push("role");
        values.push(role);
    }

    const placeholders = values.map((_, i) => `$${i + 1}`).join(", ");

    const result = await pool.query(
        `
        INSERT INTO users (${insertCols.join(", ")})
        VALUES (${placeholders})
        RETURNING ${idCol} AS user_id, ${idCol} AS id, name, email, ${hasRole ? "role" : "'USER' AS role"}, created_at
        `,
        values
    );

    return result.rows[0];
};

// Find user using email (for login)
const findUserByEmail = async (email) => {
    const { idCol, hasPasswordHash, hasRole } = await getUserColumns();
    const passCol = hasPasswordHash ? "password_hash" : "password";

    const result = await pool.query(
        `
        SELECT *, ${idCol} AS user_id, ${idCol} AS id, ${passCol} AS password, ${hasRole ? "role" : "'USER' AS role"}
        FROM users
        WHERE LOWER(email) = LOWER($1)
        LIMIT 1
        `,
        [email]
    );

    return result.rows[0];
};

const getUsers = async () => {
    const { idCol, hasRole } = await getUserColumns();

    const result = await pool.query(
        `
        SELECT ${idCol} AS user_id, ${idCol} AS id, name, email, ${hasRole ? "role" : "'USER' AS role"}, created_at
        FROM users
        ORDER BY ${idCol}
        `
    );

    return result.rows;
};

const deleteUser = async (id) => {
    const { idCol, hasRole } = await getUserColumns();

    const result = await pool.query(
        `
        DELETE FROM users
        WHERE ${idCol} = $1
        RETURNING ${idCol} AS user_id, ${idCol} AS id, name, email, ${hasRole ? "role" : "'USER' AS role"}, created_at
        `,
        [id]
    );

    return result.rows[0];
};

module.exports = {
    createUser,
    findUserByEmail,
    getUsers,
    deleteUser
};
