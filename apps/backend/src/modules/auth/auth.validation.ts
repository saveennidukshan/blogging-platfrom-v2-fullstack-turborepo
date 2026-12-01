import Joi from "joi";

export const registerSchema = Joi.object({
  email: Joi.string()
    .email()
    .required()
    .messages({
      "string.email": "Please provide a valid email",
      "any.required": "Email is required",
    }),

  password: Joi.string()
    .min(8)
    .max(100)
    .required()
    .messages({
      "string.min": "Password must be at least 8 characters",
      "any.required": "Password is required",
    }),

  username: Joi.string()
    .min(2)
    .max(100)
    .required()
    .allow(null, ""),
});

export const loginSchema = Joi.object({
  email: Joi.string()
    .email()
    .required(),

  password: Joi.string()
    .required(),
});

export const usernameSchema = Joi.object({
  username: Joi.string()
  .pattern(/^[a-z-0-9_]+$/)
  .min(3)
  .max(30)
  .required()
  .messages({
    "string.pattern.base": "Username can only contain simple letters, numbers, and underscores.",
    "string.min": "Username must be at least 3 characters.",
    "string.max": "Username cannot exceed 30 characters.",
    "string.empty": "Username is required."
  })
});

export const forgotPasswordSchema = Joi.object({
  email: Joi.string()
    .email()
    .required()
    .messages({
      "string.email": "Please provide a valid email",
      "any.required": "Email is required",
    })
});