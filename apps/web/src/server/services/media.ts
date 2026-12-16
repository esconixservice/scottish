import "server-only";

import type { UploadSignatureDto } from "@scottish/shared";
import { v2 as cloudinary } from "cloudinary";
import { cloudinaryEnv } from "../env";
import { serviceUnavailable } from "../http";

/**
 * Image uploads go straight from the admin's browser to Cloudinary, so large
 * photos never pass through a serverless function (Vercel caps request bodies
 * at 4.5 MB). The server only signs the upload; the API secret never leaves it.
 */

export type { UploadSignatureDto };

export function signUpload(): UploadSignatureDto {
  const env = cloudinaryEnv();
  if (!env) throw serviceUnavailable("Image uploads need CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET. You can paste an image URL instead.");
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request({ timestamp, folder: env.folder }, env.apiSecret);
  return {
    cloudName: env.cloudName,
    apiKey: env.apiKey,
    timestamp,
    signature,
    folder: env.folder,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.cloudName}/image/upload`,
  };
}

export function isUploadConfigured(): boolean {
  return cloudinaryEnv() !== null;
}
