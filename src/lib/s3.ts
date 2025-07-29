import { PutObjectCommand, type PutObjectCommandInput, S3Client } from "@aws-sdk/client-s3";
import { env } from "@/config/env";
import logger from "./logger";
import sharp from "sharp";
import { v4 as uuid } from "uuid";

export enum S3Buckets {
  UserAvatars = "user-avatars",
  EventFlyers = "event-flyers",
  OrganizerCovers = "organizer-covers",
}

class S3 {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly bucketRegion: string;
  private readonly folder: string;

  /**
   * @param bucketName — the S3 bucket folder you want to use for uploads
   * @throws Error if bucketName is falsy or an empty string
   */
  constructor(bucketName: S3Buckets) {
    if (!bucketName || bucketName.trim() === "") {
      throw new Error("The S3 bucket folder name must be provided when initializing S3");
    }

    // Use environment variables for bucket and region
    this.bucketRegion = env.AWS_REGION;
    this.bucket = env.AWS_S3_BUCKET;

    // Use the bucket name as the folder name
    this.folder = bucketName;

    this.client = new S3Client({
      region: this.bucketRegion,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }

  /**
   * Uploads a file to the pre-configured bucket folder
   * If a file is an image, it will be converted to WebP format
   * Other file types will be uploaded as-is
   *
   * @param file - the browser File (or Node.js Buffer/File) to upload
   * @param options - resize and conversion options
   */
  async uploadFile(
    file: File,
    options?: {
      resize?: {
        height?: number;
        width?: number;
        fit?: "cover" | "contain" | "fill" | "inside" | "outside";
      };
    },
  ) {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let fileBuffer: Buffer;
    let contentType: string;
    let fileName: string;
    const uniqueId = `${uuid()}-${Date.now()}`;

    // Check if the file is an image
    if (file.type.startsWith("image/")) {
      // Convert image to WebP
      fileBuffer = await sharp(buffer)
        .webp()
        .resize(options?.resize ?? undefined)
        .toBuffer();
      contentType = "image/webp";

      // Extract the original name without extension and add WebP extension
      const baseFileName = file.name.split(".").slice(0, -1).join(".") || file.name;
      fileName = `${baseFileName}-${uniqueId}.webp`;
    } else {
      // For non-image files, use the original buffer and content type
      fileBuffer = buffer;
      contentType = file.type;
      fileName = `${file.name}-${uniqueId}`;
    }

    // Create the full key with folder structure
    const fileKey = `${this.folder}/${fileName}`;

    const params: PutObjectCommandInput = {
      Bucket: this.bucket,
      Key: fileKey,
      Body: fileBuffer,
      ContentType: contentType,
    };

    try {
      const command = new PutObjectCommand(params);
      const response = await this.client.send(command);
      const bucketFileURL = `https://${this.bucket}.s3.${this.bucketRegion}.amazonaws.com/${fileKey}`;

      const cdnFileURL =
        env.NODE_ENV === "production" ? `https://assets.avenueticketing.com/${fileKey}` : null;

      return { response, fileName: fileKey, bucketFileURL, cdnFileURL };
    } catch (error) {
      logger.error("Error uploading file to S3", {
        module: "s3",
        action: "s3:upload",
        error: error,
      });
      throw error;
    }
  }
}

export default S3;
