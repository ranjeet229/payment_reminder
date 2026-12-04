import { createHash, randomBytes } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { env } from "../../config/env";
import { AuthSession } from "../../models/auth-session";
import { User } from "../../models/user";
import { asyncHandler } from "../../shared/async-handler";

export const sessionCookieName = "payping_session";

export function getSessionCookieOptions(rememberMe = false) {
  const maxAge = rememberMe
    ? 30 * 24 * 60 * 60 * 1000
    : 12 * 60 * 60 * 1000;
  return {
    httpOnly: true,
    secure: env.SESSION_COOKIE_SECURE,
    sameSite: "lax" as const,
    path: "/api/v1",
    maxAge,
  };
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function readSessionToken(req: Request): string | undefined {
  const cookieHeader = req.get("Cookie");
  if (!cookieHeader) return undefined;
  const prefix = `${sessionCookieName}=`;
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie?.slice(prefix.length);
}

export async function createSession(
  userId: Types.ObjectId,
  res: Response,
  rememberMe = false,
): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(
    Date.now() + getSessionCookieOptions(rememberMe).maxAge,
  );
  await AuthSession.create({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });
  res.cookie(sessionCookieName, token, getSessionCookieOptions(rememberMe));
}

export async function destroySession(req: Request, res: Response): Promise<void> {
  const token = readSessionToken(req);
  if (token) await AuthSession.deleteOne({ tokenHash: hashToken(token) });
  const options = getSessionCookieOptions();
  res.clearCookie(sessionCookieName, {
    httpOnly: options.httpOnly,
    secure: options.secure,
    sameSite: options.sameSite,
    path: options.path,
  });
}

export const requireAuthMiddleware = asyncHandler(
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = readSessionToken(req);
    if (!token) {
      res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Please sign in to continue" },
      });
      return;
    }

    const session = await AuthSession.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    }).select("userId");
    if (!session) {
      const options = getSessionCookieOptions();
      res.clearCookie(sessionCookieName, {
        httpOnly: options.httpOnly,
        secure: options.secure,
        sameSite: options.sameSite,
        path: options.path,
      });
      res.status(401).json({
        success: false,
        error: {
          code: "SESSION_EXPIRED",
          message: "Your session has expired. Please sign in again.",
        },
      });
      return;
    }

    const userExists = await User.exists({ _id: session.userId });
    if (!userExists) {
      await AuthSession.deleteOne({ _id: session._id });
      const options = getSessionCookieOptions();
      res.clearCookie(sessionCookieName, {
        httpOnly: options.httpOnly,
        secure: options.secure,
        sameSite: options.sameSite,
        path: options.path,
      });
      res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Please sign in to continue" },
      });
      return;
    }

    req.userId = session.userId.toString();
    next();
  },
);
