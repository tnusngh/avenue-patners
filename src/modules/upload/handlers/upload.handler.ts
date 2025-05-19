import factory from "@/lib/factory";
import { enforceAuthMiddleware, getUserMiddleware } from "@/middlewares";
import S3 from "@/lib/s3";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";

/**
 * @description Upload a file to S3
 * @param c - The context object
 * @returns A JSON response with the file URL
 */
export const uploadFileHandler = factory.createHandlers(
  getUserMiddleware,
  enforceAuthMiddleware,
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

      const bucketName: "avenue-event-flyers" | "avenue-user-avatars" =
        type === "user-avatar" ? "avenue-user-avatars" : "avenue-event-flyers";

      const s3 = new S3(bucketName);

      const { bucketFileURL, cdnFileURL } = await s3.uploadFile(
        file,
        type === "user-avatar"
          ? {
              resize: {
                height: 250,
                width: 250,
                fit: "cover",
              },
            }
          : undefined,
      );

      logger.info("File uploaded successfully", {
        module: "upload",
        action: "handler:uploadFileHandler",
        bucketFileURL,
      });

      return c.json({
        message: "File uploaded successfully",
        payload: {
          fileUrl: cdnFileURL || bucketFileURL,
        },
      });
    } catch (err) {
      logger.error("failed to upload file in postUploadFileHandler", {
        module: "upload",
        action: "handler:uploadFileHandler",
        error: err,
      });

      if (err instanceof HTTPException) {
        throw err;
      }

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({ message: "Internal Server Error" }),
      });
    }
  },
);
