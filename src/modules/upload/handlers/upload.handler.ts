import factory from "@/lib/factory";
import { authMiddleware } from "@/middlewares";
import S3 from "@/lib/s3";
import logger from "@/lib/logger";
import { HTTPException } from "hono/http-exception";
import StatusCodes from "@/config/status-codes";

/**
 * @description Upload a file to S3
 * @param c - The context object
 * @returns A JSON response with the file URL
 */
export const uploadFileHandler = factory.createHandlers(authMiddleware, async (c) => {
  try {
    const { file } = await c.req.parseBody();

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

    const s3 = new S3();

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
});
