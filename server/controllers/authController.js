
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");


const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/"
};


function publicUser(user) {
    return {
        id: user.id || user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone || "",
        addresses: user.addresses || []
    };
}

function createSession(res, user) {
    const token = jwt.sign(
        { id: user.id },
        process.env.JWT_SECRET,
        { expiresIn: "1d", algorithm: "HS256" }
    );

    res.cookie("vestra_token", token, {
        ...cookieOptions,
        maxAge: 24 * 60 * 60 * 1000
    });
}

async function register(req, res) {
    try {
        const { name, email, password } = req.body;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            name.trim().length > 80 ||
            typeof email !== "string" ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            typeof password !== "string" ||
            password.length < 12 ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                message: "Enter valid details and a password of at least 12 characters"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await User.findOne({
            email: normalizedEmail
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Email is already registered"
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            passwordHash,
            role: "customer"
        });

        createSession(res, user);

        return res.status(201).json({
            message: "Registration successful",
            user: publicUser(user)
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: "Email is already registered"
            });
        }

        console.error(error);
        return res.status(500).json({
            message: "Registration failed"
        });
    }
}

async function login(req, res) {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const user = await User.findOne({
            email: email.trim().toLowerCase()
        }).select("+passwordHash");

        if (
            !user ||
            user.status !== "active" ||
            !(await bcrypt.compare(password, user.passwordHash))
        ) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        createSession(res, user);

        return res.json({
            message: "Login successful",
            user: publicUser(user)
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: "Login failed"
        });
    }
}

function getMe(req, res) {
    return res.json({
        user: publicUser(req.user)
    });
}

function logout(req, res) {
    res.clearCookie("vestra_token", cookieOptions);

    return res.json({
        message: "Logged out successfully"
    });
}

async function addAddress(req, res) {
    try {
        const { fullName, phone, addressLine1, addressLine2, city, state, postalCode, country } = req.body;

        if (
            !fullName || typeof fullName !== "string" || !fullName.trim() ||
            !phone || typeof phone !== "string" || !phone.trim() ||
            !addressLine1 || typeof addressLine1 !== "string" || !addressLine1.trim() ||
            !city || typeof city !== "string" || !city.trim() ||
            !postalCode || typeof postalCode !== "string" || !postalCode.trim()
        ) {
            return res.status(400).json({
                message: "Full name, phone, address line 1, city, and PIN code are required."
            });
        }

        const newAddress = {
            fullName: fullName.trim(),
            phone: phone.trim(),
            addressLine1: addressLine1.trim(),
            addressLine2: (addressLine2 || "").trim(),
            addressLine: addressLine1.trim(),
            city: city.trim(),
            state: (state || "").trim(),
            postalCode: postalCode.trim(),
            country: country?.trim() || "India"
        };

        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.addresses = user.addresses || [];
        user.addresses.push(newAddress);
        await user.save();

        return res.status(201).json({
            message: "Address saved successfully.",
            addresses: user.addresses,
            user: publicUser(user)
        });
    } catch (error) {
        console.error("Add address error:", error);
        return res.status(500).json({ message: "Failed to save address." });
    }
}

async function deleteAddress(req, res) {
    try {
        const { addressId } = req.params;
        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.addresses = (user.addresses || []).filter(
            (addr) => String(addr._id) !== String(addressId)
        );
        await user.save();

        return res.status(200).json({
            message: "Address removed successfully.",
            addresses: user.addresses,
            user: publicUser(user)
        });
    } catch (error) {
        console.error("Delete address error:", error);
        return res.status(500).json({ message: "Failed to delete address." });
    }
}

module.exports = {
    register,
    login,
    getMe,
    logout,
    addAddress,
    deleteAddress
};
