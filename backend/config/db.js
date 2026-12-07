const { Pool } = require("pg");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const pool = new Pool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || "app_monitoring_db",
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD !== undefined ? String(process.env.DB_PASSWORD) : ""
});

module.exports = pool;