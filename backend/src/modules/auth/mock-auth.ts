import type { NextFunction, Request, Response } from "express";
import { env } from "../../config/env";

export function mockAuthMiddleware(
  _req: Request,
  _res: Response,
  next: NextFunction,
): void {
  _req.userId = env.DEV_USER_ID;
  next();
}
