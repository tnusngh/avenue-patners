import type { Context } from "hono";
import logger from "@/lib/logger";
import S3 from "@/lib/s3";

/**
 * @description Upload a file to S3
 * @param c - The context object
 * @returns A JSON response with the file URL
 */
export async function postUploadFileHandler(c: Context) {
  try {
    const { file } = await c.req.parseBody();

    if (!file) {
      return c.json({ message: "No file uploaded" }, 400);
    }

    if (typeof file === "string") {
      return c.json({ message: "File is not a valid file" }, 400);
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

    return c.json(
      {
        message: "Internal Server Error",
      },
      500,
    );
  }
}
