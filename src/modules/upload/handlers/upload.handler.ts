import factory from "@/lib/factory";
import { authMiddleware } from "@/middlewares";
import S3 from "@/lib/s3";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { env } from "@/config/env";

/**
 * @description Upload a file to S3
 * @param c - The context object
 * @returns A JSON response with the file URL
 */
export const uploadFileHandler = factory.createHandlers(
  authMiddleware,
  zValidator("param", z.object({ type: z.enum(["user-avatar", "event-flyer"]) })),
  async (c) => {
    try {
      const { file } = await c.req.parseBody();
      const type = c.req.valid("param").type;

      if (!file) {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "No file uploaded" }),
        });
      }

      if (typeof file === "string") {
        throw new HTTPException(StatusCodes.HTTP_400_BAD_REQUEST, {
          res: c.json({ message: "File is not a valid file" }),
        });
      }

      const bucketName =
        (type === "user-avatar" && `avenue-user-avatars-${env.NODE_ENV}`) ||
        (type === "event-flyer" && "still-yet-to-be-made") ||
        "";

      const s3 = new S3(bucketName);

      const { fileUrl } = await s3.uploadFile(file);

      return c.json({
        message: "File uploaded successfully",
        payload: {
          fileUrl,
        },
      });
    } catch (err) {
      logger.error("failed to upload file in postUploadFileHandler", err);

      if (err instanceof HTTPException) {
        throw err;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
