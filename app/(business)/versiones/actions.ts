"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { AppError } from "@/lib/errors/app-error";
import { handleActionErrors } from "@/lib/errors/handle-action-errors";
import { getUserDefaultBusiness } from "@/lib/services/supplies";
import { createVersionService } from "@/lib/services/versions";

const VERSIONS_PATH = "/versiones";

export const generateVersion = handleActionErrors(async (_prev: unknown, _data: FormData) => {
  const user = await requireUser();
  const business = await getUserDefaultBusiness(user.id);
  if (!business) throw new AppError("VERSION_NO_BUSINESS");

  await createVersionService(user.id, business.id);
  revalidatePath(VERSIONS_PATH);
});
