"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

// ===== Notifikasi in-app (scaffold P19) =====
export async function tandaiDibaca(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("id"));

  await db.notification.updateMany({
    where: {
      id,
      tenantId: user.tenantId,
      readAt: null,
      OR: [{ role: null }, { role: user.role }],
    },
    data: { readAt: new Date() },
  });

  revalidatePath("/app/notifikasi");
  revalidatePath("/app");
}

export async function tandaiSemuaDibaca() {
  const user = await requireUser();

  await db.notification.updateMany({
    where: {
      tenantId: user.tenantId,
      readAt: null,
      OR: [{ role: null }, { role: user.role }],
    },
    data: { readAt: new Date() },
  });

  revalidatePath("/app/notifikasi");
  revalidatePath("/app");
}
