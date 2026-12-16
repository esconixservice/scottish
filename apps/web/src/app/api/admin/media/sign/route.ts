import { requireAdmin } from "@/server/auth";
import { json, route } from "@/server/http";
import { isUploadConfigured, signUpload } from "@/server/services/media";

/** Whether direct-to-Cloudinary uploads are available. */
export const GET = route(async (request) => {
  await requireAdmin(request);
  return json({ configured: isUploadConfigured() });
});

/** A short-lived signature for one direct browser upload to Cloudinary. */
export const POST = route(async (request) => {
  await requireAdmin(request);
  return json(signUpload());
});
