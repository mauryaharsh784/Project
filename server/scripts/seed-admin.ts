import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { User } from "../src/models/index.js";

const email = env.ADMIN_EMAIL.trim().toLowerCase();
const password = env.ADMIN_PASSWORD;

if (!email || !password) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env before running this script.");
  process.exit(1);
}
if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
  console.error("ADMIN_PASSWORD must be at least 12 characters and include upper-case, lower-case and a digit.");
  process.exit(1);
}

await connectDB();
const existing = await User.findOne({ email });
if (existing) {
  console.log(`A user with ${email} already exists (role: ${existing.role}). Nothing changed.`);
} else {
  await User.create({
    name: env.ADMIN_NAME,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: "admin",
    emailVerified: true,
  });
  console.log(`Admin ${email} created. Remove ADMIN_PASSWORD from your .env now.`);
}
await disconnectDB();
