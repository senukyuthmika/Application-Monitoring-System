const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const {
    findUserByEmail,
    createUser
} = require("../models/userModel");
const { logSystemEvent } = require("../services/systemLogService");

// Register Controller
const register = async (req, res) => {
    try {
        const {
            name,
            email,
            password
        } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "Name, email, and password are required"
            });
        }

        const trimmedName = String(name).trim();
        const trimmedEmail = String(email).trim().toLowerCase();

        if (!trimmedName) {
            return res.status(400).json({
                message: "Name cannot be empty"
            });
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(trimmedEmail)) {
            return res.status(400).json({
                message: "Please enter a valid email address"
            });
        }

        if (String(password).length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters long"
            });
        }

        // Check if user already exists
        const existingUser = await findUserByEmail(trimmedEmail);
        if (existingUser) {
            return res.status(409).json({
                message: "An account with this email already exists"
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create new user in the database
        const user = await createUser(
            trimmedName,
            trimmedEmail,
            hashedPassword,
            "USER"
        );

        const userId = user.user_id || user.id;
        const userRole = (user.role || "USER").toUpperCase();

        try {
            await logSystemEvent(
                "USER_REGISTERED",
                "A new user registered successfully",
                {
                    userId,
                    email: trimmedEmail,
                    role: userRole
                }
            );
        } catch (logError) {
            console.warn("Registration log could not be saved:", logError.message);
        }

        // Create JWT token
        const token = jwt.sign(
            {
                user_id: userId,
                role: userRole
            },
            process.env.JWT_SECRET || "default_jwt_secret",
            {
                expiresIn: "1h"
            }
        );

        res.status(201).json({
            message: "Registration successful",
            token,
            user: {
                id: userId,
                name: user.name,
                email: user.email,
                role: userRole
            }
        });

    } catch (error) {
        console.error("Register error:", error);

        if (error.code === "23505") {
            return res.status(409).json({
                message: "An account with this email already exists"
            });
        }

        res.status(500).json({
            message: "Failed to register user"
        });
    }
};

// Login Controller
const login = async (req, res) => {
    try {
        const {
            email,
            password
        } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const trimmedEmail = String(email).trim().toLowerCase();

        // Find user by email
        const user = await findUserByEmail(trimmedEmail);

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        // Compare entered password with database password
        const dbPassword = user.password || user.password_hash;
        const isPasswordValid = await bcrypt.compare(
            password,
            dbPassword
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid password"
            });
        }

        const userId = user.user_id || user.id;
        const userRole = (user.role || "USER").toUpperCase();

        // Create JWT token
        const token = jwt.sign(
            {
                user_id: userId,
                role: userRole
            },
            process.env.JWT_SECRET || "default_jwt_secret",
            {
                expiresIn: "1h"
            }
        );

        res.status(200).json({
            message: "Login successful",
            token,
            user: {
                id: userId,
                name: user.name,
                email: user.email,
                role: userRole
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
            message: "Server error during login"
        });
    }
};

module.exports = {
    login,
    register
};