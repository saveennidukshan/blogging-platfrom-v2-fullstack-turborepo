
import type { ErrorRequestHandler } from "express";
import { ApplicatioError } from "../shared/application-errors";

export const globalErrorHandler: ErrorRequestHandler = (err, req, res, next) => {
    const requestId = String(res.locals.requestId ?? "unknown");
    if (err instanceof ApplicatioError) {
      res.status(err.statusCode).json({
        success: false,
        message: err.message,
        error: {
          code: err.code,
          ...(err.details === undefined ? {} : { details: err.details }),
        },
        meta: { requestId },
      });
      return;
    }
    if (err instanceof TypeError) {
        res.status(400).json({
        success: false,
        message: "Invalid JSON request body",
        error: {
          code: "INVALID_JSON",
        },
        meta: { requestId },
      });
      return;
    }

    res.status(500).json({
        success: false,
        message: "Internal server error",
        error: {
          code: "INTERNAL_ERR",
          ...(err.details === undefined ? {} : { details: err.details }),
        },
        meta: { requestId },
      });
};
