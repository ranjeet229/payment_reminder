import { Router } from "express";
import { User } from "../../models/user";
import { AppError } from "../../shared/errors";
import { asyncHandler } from "../../shared/async-handler";
import { success } from "../../shared/response";
import { validateBody } from "../../shared/validation";
import { preferencesSchema } from "../reminders/schemas";

export const userRouter = Router();

userRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).select("name email timezone");
    if (!user)
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        "Authenticated user was not found",
      );
    success(res, user);
  }),
);

userRouter.get(
  "/preferences",
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).select(
      "notificationPreferences",
    );
    if (!user)
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        "Authenticated user was not found",
      );
    success(res, user.notificationPreferences);
  }),
);

userRouter.patch(
  "/preferences",
  validateBody(preferencesSchema),
  asyncHandler(async (req, res) => {
    const preferences = preferencesSchema.parse(req.body);
    const user = await User.findByIdAndUpdate(
      req.userId,
      {
        $set: Object.fromEntries(
          Object.entries(preferences).map(([key, value]) => [
            `notificationPreferences.${key}`,
            value,
          ]),
        ),
      },
      { new: true, runValidators: true },
    ).select("notificationPreferences");
    if (!user)
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        "Authenticated user was not found",
      );
    success(res, user.notificationPreferences);
  }),
);
