import { betterAuth } from "better-auth";
import { cache } from "react";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "./db";
import { account, session, user, verification } from "./db/schema";
import { rateLimit } from "./rate-limit";
import { verifyTurnstile } from "./turnstile";
import { checkEmailDeliverable } from "./email-check";

const verificationEnabled = process.env.REQUIRE_EMAIL_VERIFICATION === "true";

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;

const PROTECTED_AUTH_PATHS = new Set([
  "/sign-up/email",
  "/sign-in/email",
  "/request-password-reset",
  "/reset-password",
]);

function requestIp(headers: Headers | undefined): string {
  const forwarded = headers?.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers?.get("cf-connecting-ip") ?? "unknown";
}

function secret(): string {
  const value = process.env.BETTER_AUTH_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("BETTER_AUTH_SECRET is required in production.");
  }
  // Development-only placeholder. Real deployments must set BETTER_AUTH_SECRET.
  return "eduman-development-only-secret-please-change";
}

function createAuth() {
  return betterAuth({
    appName: "EduMan",
    // In development and previews the base URL is inferred from the request.
    // Production deployments must set BETTER_AUTH_URL to the public origin.
    baseURL: process.env.NODE_ENV === "production" ? process.env.BETTER_AUTH_URL : undefined,
    trustedOrigins: (request) => {
      const origins = [process.env.BETTER_AUTH_URL, process.env.NEXT_PUBLIC_APP_URL].filter(
        (value): value is string => Boolean(value),
      );
      if (process.env.NODE_ENV !== "production" && request) {
        origins.push(new URL(request.url).origin);
        const headerOrigin = request.headers.get("origin");
        if (headerOrigin && headerOrigin !== "null") origins.push(headerOrigin);
      }
      return origins;
    },
    secret: secret(),
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: verificationEnabled,
      autoSignIn: true,
      sendResetPassword: async ({ user: authUser, url }) => {
        const { sendPasswordResetEmail } = await import("./email");
        await sendPasswordResetEmail(authUser.email, authUser.name, url);
      },
    },
    emailVerification: {
      sendOnSignUp: verificationEnabled,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user: authUser, url }) => {
        const { sendVerificationEmail } = await import("./email");
        await sendVerificationEmail(authUser.email, authUser.name, url);
      },
    },
    socialProviders:
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: process.env.GOOGLE_CLIENT_ID,
              clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            },
          }
        : undefined,
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      // Read the user row on every request so profile edits (name, photo)
      // appear immediately and sessions stay verified server-side.
      cookieCache: { enabled: false },
    },
    user: {
      changeEmail: { enabled: false },
      deleteUser: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 120,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const path = ctx.path;
        if (!PROTECTED_AUTH_PATHS.has(path)) return;

        const headers = new Headers(ctx.headers);
        const ip = requestIp(headers);
        const strict = path === "/sign-in/email" || path === "/sign-up/email";
        const limit = await rateLimit(
          `auth:${path}:${ip}`,
          strict ? 10 : 5,
          15 * 60,
        );
        if (!limit.allowed) {
          throw new APIError("TOO_MANY_REQUESTS", {
            message: `Too many attempts. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minutes.`,
          });
        }

        if (path === "/sign-up/email" || path === "/sign-in/email") {
          const token = headers.get("x-turnstile-token");
          const check = await verifyTurnstile(token, ip);
          if (!check.ok) {
            throw new APIError("BAD_REQUEST", {
              message: check.error ?? "Human verification failed.",
            });
          }
        }

        if (path === "/sign-up/email") {
          const body = ctx.body as { password?: unknown; email?: unknown } | undefined;
          if (typeof body?.password !== "string" || !PASSWORD_PATTERN.test(body.password)) {
            throw new APIError("BAD_REQUEST", {
              message: "Password must be at least 8 characters and include a letter and a number.",
            });
          }
          if (typeof body?.email === "string") {
            const check = await checkEmailDeliverable(body.email);
            if (!check.ok) {
              throw new APIError("BAD_REQUEST", {
                message: check.message ?? "Enter a real email address.",
              });
            }
          }
        }
      }),
    },
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;

// One auth instance per request. The Drizzle adapter captures the request's
// database pool, and Cloudflare Workers bind sockets to the request that
// opened them, so a global instance would reuse another request's sockets.
export const getAuth = cache((): Auth => createAuth());
