import { Router } from "express";
import rateLimit from "express-rate-limit";
import { User } from "../../models/user";
import { AppError } from "../../shared/errors";
import { asyncHandler } from "../../shared/async-handler";
import { success } from "../../shared/response";
import { validateBody } from "../../shared/validation";
import { AuthSession } from "../../models/auth-session";
import {
  requireAuthMiddleware,
  createSession,
  destroySession,
} from "./session";
import { hashPassword, verifyPassword } from "./password";
import { signinSchema, signupSchema } from "./schemas";
import { env } from "../../config/env";

export const authRouter = Router();

authRouter.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.NODE_ENV === "test" ? 100 : 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: "AUTH_RATE_LIMITED",
        message: "Too many sign-in attempts. Please try again later.",
      },
    },
  }),
);

const dummyPasswordHash = hashPassword("payping-invalid-account-password");

authRouter.post(
  "/signup",
  validateBody(signupSchema),
  asyncHandler(async (req, res) => {
    const body = signupSchema.parse(req.body);
    if (await User.exists({ email: body.email })) {
      throw new AppError(
        409,
        "EMAIL_ALREADY_REGISTERED",
        "An account with this email already exists",
      );
    }

    let user;
    try {
      user = await User.create({
        name: body.name,
        email: body.email,
        passwordHash: await hashPassword(body.password),
        timezone: body.timezone,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000
      ) {
        throw new AppError(
          409,
          "EMAIL_ALREADY_REGISTERED",
          "An account with this email already exists",
        );
      }
      throw error;
    }

    await destroySession(req, res);
    await createSession(user._id, res, true);
    const safeUser = user.toObject();
    Reflect.deleteProperty(safeUser, "passwordHash");
    success(res, safeUser, 201);
  }),
);

authRouter.post(
  "/signin",
  validateBody(signinSchema),
  asyncHandler(async (req, res) => {
    const body = signinSchema.parse(req.body);
    const user = await User.findOne({ email: body.email }).select("+passwordHash");
    const passwordMatches = await verifyPassword(
      body.password,
      user?.passwordHash ?? (await dummyPasswordHash),
    );
    if (!user || !passwordMatches) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
    }

    await AuthSession.deleteMany({
      userId: user._id,
      expiresAt: { $lte: new Date() },
    });
    await destroySession(req, res);
    await createSession(user._id, res, body.rememberMe);
    const safeUser = user.toObject();
    Reflect.deleteProperty(safeUser, "passwordHash");
    success(res, safeUser);
  }),
);

authRouter.post(
  "/logout",
  requireAuthMiddleware,
  asyncHandler(async (req, res) => {
    await destroySession(req, res);
    success(res, { signedOut: true });
  }),
);
