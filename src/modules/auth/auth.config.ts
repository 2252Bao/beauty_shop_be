const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 32 || jwtSecret.startsWith("replace-with-")) {
  throw new Error("JWT_SECRET must be configured with a random value of at least 32 characters.");
}

export const JWT_SECRET = jwtSecret;
export const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || "1d") as
  | `${number}${"d" | "h" | "m" | "s"}`
  | number;
