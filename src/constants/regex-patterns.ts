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
   * Validates URLs from avenueticketing.com assets or AWS S3 buckets (event flyers, user avatars, organizer covers, backend images)
   * Examples:
   * - https://assets.avenueticketing.com/image.jpg
   * - https://assets.avenueticketing.com/folder/image.jpg
   * - https://assets.avenueticketing.com/folder/subfolder/image.jpg
   * - https://avenue-event-flyers-development.s3.eu-north-1.amazonaws.com/image.webp
   * - https://avenue-user-avatars-alpha.s3.eu-north-1.amazonaws.com/folder/image.webp
   * - https://avenue-organizer-covers-production.s3.eu-north-1.amazonaws.com/folder/subfolder/image.webp
   * - https://ash-backend-images.s3.amazonaws.com/1749115307597-1749115211242.webp
   */
  ASSET_URL:
    /^https:\/\/(?:assets\.avenueticketing\.com|avenue-(?:event-flyers|user-avatars|organizer-covers)-(?:alpha|development|production)\.s3\.eu-north-1\.amazonaws\.com|ash-backend-images\.s3\.amazonaws\.com)\/(?:[a-zA-Z0-9\-_.]+\/)*[a-zA-Z0-9\-_.]+$/,
  /**
   * Validate if the phone number is in correct format eg: +12345678901
   */
  PHONE: /^\+[1-9]\d{1,14}$/,

  MM_DD_YYYY_DATE: /^\d{2}-\d{2}-\d{4}$/,
} as const;
