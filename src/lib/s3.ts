import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { env } from "../config/env";
import logger from "./logger";

/**
 * @description
 * S3 class for uploading files to S3
 */
class S3 {
  private s3 = new S3Client({
    region: env.AWS_BUCKET_REGION,
    credentials: {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
  });

  /**
   * Uploads a file to S3
   *
   * @param file - The file to upload
   * @returns The response from S3
   */
  async uploadFile(file: File) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const command = new PutObjectCommand({
        Bucket: env.AWS_BUCKET_NAME,
        Key: file.name + "-" + Math.random() * 1000000 + "-" + Date.now(),
        Body: buffer,
        ContentType: file.type,
      });

      const response = await this.s3.send(command);
      logger.info(`File uploaded to S3`, response);

      const fileUrl = `https://${env.AWS_BUCKET_NAME}.s3.${env.AWS_BUCKET_REGION}.amazonaws.com/${command.input.Key}`;
      return { response, fileUrl };
    } catch (error) {
      logger.error("Error uploading file to S3", error);
      throw error;
    }
  }
}

export default S3;
