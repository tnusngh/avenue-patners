export const bucket = new sst.aws.Bucket("Bucket", { public: true });
export const BUCKET_DOMAIN = $interpolate`https://${bucket.domain}`;
export const BUCKET_NAME = bucket.name;
