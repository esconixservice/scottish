import { requireAdmin } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { getAdminSettings, updateSettings } from "@/server/services/settings";
import { updateSettingsSchema } from "@/server/validation";

export const GET = route(async (request) => {
  await requireAdmin(request);
  return json(await getAdminSettings());
});

export const PUT = route(async (request) => {
  await requireAdmin(request);
  return json(await updateSettings(await parseBody(request, updateSettingsSchema)));
});
