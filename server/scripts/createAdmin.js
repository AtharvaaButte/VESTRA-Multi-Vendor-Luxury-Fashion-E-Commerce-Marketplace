require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

async function createAdmin() {
    try {
        const mongoURI =
            process.env.MONGO_URI ||
            process.env.MONGODB_URI ||
            "mongodb://localhost:27017/vestra_db";

        await mongoose.connect(mongoURI);

        const email = "admin@vestra.in";
        let admin = await User.findOne({ email });

        if (admin) {
            admin.role = "admin";
            admin.status = "active";
            await admin.save();
            console.log(`Admin user '${email}' already exists and has role 'admin'.`);
        } else {
            const passwordHash = await bcrypt.hash("Admin@12345678", 12);
            admin = await User.create({
                name: "VESTRA Admin",
                email,
                passwordHash,
                role: "admin",
                status: "active"
            });
            console.log(`Created new Admin account: ${email} (Password: Admin@12345678)`);
        }
    } catch (error) {
        console.error("Failed to create admin:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

createAdmin();
