import factory from "@/lib/factory";
import S3, { S3Buckets } from "@/lib/s3";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { PermissionGuards } from "@/middlewares/enforce-permission.middleware";

/**
 * @description Upload a file to S3
 * @param c - The context object
 * @returns A JSON response with the file URL
 */
export const uploadFileHandler = factory.createHandlers(
  PermissionGuards.uploads.create(),
  zValidator("param", z.object({ type: z.nativeEnum(S3Buckets) })),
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

      const s3 = new S3(type);

      const { bucketFileURL, cdnFileURL } = await s3.uploadFile(
        file,
        type === S3Buckets.UserAvatars
          ? {
              resize: {
                height: 500,
                width: 500,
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
