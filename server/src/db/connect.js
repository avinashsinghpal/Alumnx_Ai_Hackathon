import mongoose from "mongoose";
import { logger } from "../utils/logger.js";

mongoose.set("sanitizeFilter", true);

export async function connectDb(uri) {
  if (!uri) {
    throw new Error("MONGODB_URI is required to connect to MongoDB.");
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });
  logger.info("Connected to MongoDB");
  return mongoose.connection;
}
