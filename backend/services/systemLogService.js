const pool = require("../config/db");

const logSystemEvent = async (eventType, message, metadata = {}) => {
    await pool.query(
        `
        INSERT INTO system_logs (event_type, message, metadata)
        VALUES ($1, $2, $3::jsonb)
        `,
        [eventType, message, JSON.stringify(metadata)]
    );
};

module.exports = {
    logSystemEvent
};