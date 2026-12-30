import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { getEnv } from "../src/config/env.js";
import { connectDb } from "../src/db/connect.js";
import { User } from "../src/models/User.js";

async function run() {
  const env = getEnv();
  const name = (process.env.ADMIN_NAME || "Alumnx Admin").trim();
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";

  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required.");
  }
  if (password.length < 8) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters.");
  }

  await connectDb(env.mongodbUri);

  const existing = await User.findOne({ email });
  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();

  if (existing) {
    existing.role = "admin";
    existing.name = name;
    existing.passwordHash = passwordHash;
    await existing.save();
    process.stdout.write("Existing user updated to admin.\n");
  } else {
    await User.create({
      name,
      email,
      passwordHash,
      role: "admin",
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
    });
    process.stdout.write("Admin user created.\n");
  }

  await mongoose.disconnect();
}

run().catch(async (err) => {
  process.stderr.write(`Admin creation failed: ${err.message}\n`);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
