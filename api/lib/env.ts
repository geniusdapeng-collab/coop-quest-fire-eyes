import "dotenv/config";

const isProduction = process.env.NODE_ENV === "production";
const isLocalPlay = process.env.FIRE_LOCAL_PLAY === "1";
if (isProduction && isLocalPlay && !["127.0.0.1", "::1"].includes(process.env.HOST ?? "")) {
  throw new Error("FIRE_LOCAL_PLAY requires a loopback HOST");
}

function required(name: string): string {
  const value = process.env[name];
  if (!value && isProduction && !isLocalPlay) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? "";
}

export const env = {
  appId: required("APP_ID"),
  appSecret: required("APP_SECRET"),
  isProduction,
  databaseUrl: isLocalPlay ? "" : required("DATABASE_URL"),
};
