import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";

/** Installs one safe, consistent API error boundary. Internal details are logged, never leaked. */
export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((error, req, reply) => {
    req.log.error(error);
    if (error instanceof ZodError)
      return reply
        .code(400)
        .send({
          message: "Please check the submitted details.",
          issues: error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        });
    const known = error as { statusCode?: number; message?: string };
    const status =
      known.statusCode && known.statusCode >= 400 && known.statusCode < 600
        ? known.statusCode
        : 500;
    return reply
      .code(status)
      .send({
        message:
          status === 500
            ? "An unexpected error occurred."
            : (known.message ?? "Request failed."),
      });
  });
}
