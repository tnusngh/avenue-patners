import { S3Client, PutObjectCommand, type PutObjectCommandInput } from "@aws-sdk/client-s3";
import { env } from "../config/env";
import logger from "./logger";

class S3 {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly bucketRegion: string;
  private readonly type: "user-avatars" | "event-flyers";

  /**
   * @param bucketName — the S3 bucket you want to use for uploads
   * @throws Error if bucketName is falsy or an empty string
   */
  constructor(bucketName: "avenue-user-avatars" | "avenue-event-flyers") {
    if (!bucketName || bucketName.trim() === "") {
      throw new Error("The S3 bucket name must be provided when initializing S3");
    }
    this.bucketRegion = "eu-north-1";

    if (env.NODE_ENV === "production") this.bucket = bucketName + "-production";
    else this.bucket = bucketName + "-development";

    this.type = bucketName === "avenue-user-avatars" ? "user-avatars" : "event-flyers";

    this.client = new S3Client({
      region: this.bucketRegion,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }

  /**
   * Uploads a file to the pre-configured bucket
   *
   * @param file — the browser File (or Node.js Buffer/File) to upload
   */
  async uploadFile(file: File) {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const params: PutObjectCommandInput = {
      Bucket: this.bucket,
      Key: `${file.name}-${Math.floor(Math.random() * 1e6)}-${Date.now()}`,
      Body: buffer,
      ContentType: file.type,
    };

    try {
      const command = new PutObjectCommand(params);
      const response = await this.client.send(command);
      const fileName = params.Key;
      const bucketFileURL = `https://${this.bucket}.s3.${this.bucketRegion}.amazonaws.com/${fileName}`;

      const cdnFileURL =
        env.NODE_ENV === "production"
          ? `https://assets.avenueticketing.com/${this.type}/${fileName}`
          : null;

      return { response, fileName, bucketFileURL, cdnFileURL };
    } catch (error) {
      logger.error("Error uploading file to S3", {
        module: "s3",
        action: "s3:upload",
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }
}

export default S3;
