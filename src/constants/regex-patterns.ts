/**
 * Common regex patterns used across the application
 */

export const REGEX_PATTERNS = {
  /**
   * Validates slug format: lowercase letters, numbers, and hyphens
   * Example: my-event-123, event-name
   */
  SLUG: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,

  /**
   * Validates URLs from avenueticketing.com assets or AWS S3 bucket (single bucket with folders)
   * Examples:
   * - https://assets.avenueticketing.com/image.jpg
   * - https://assets.avenueticketing.com/folder/image.jpg
   * - https://assets.avenueticketing.com/folder/subfolder/image.jpg
   * - https://avenue-assets-production.s3.us-east-1.amazonaws.com/user-avatars/image.webp
   * - https://avenue-assets-development.s3.us-east-1.amazonaws.com/event-flyers/folder/image.webp
   * - https://avenue-assets-production.s3.us-east-1.amazonaws.com/organizer-covers/folder/subfolder/image.webp
   * - https://ash-backend-images.s3.amazonaws.com/1749115307597-1749115211242.webp
   */
  ASSET_URL:
    /^https:\/\/(?:assets\.avenueticketing\.com|avenue-assets-(?:production|development)\.s3\.us-east-1\.amazonaws\.com|ash-backend-images\.s3\.amazonaws\.com)\/(?:[a-zA-Z0-9\-_.]+\/)*[a-zA-Z0-9\-_.]+$/,
  /**
   * Validate if the phone number is in correct format eg: +12345678901
   */
  PHONE: /^\+[1-9]\d{1,14}$/,

  MM_DD_YYYY_DATE: /^\d{2}-\d{2}-\d{4}$/,
} as const;
