// Unduh berkas brankas — hanya lewat signed URL (HMAC + kedaluwarsa) + sesi sah.
import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { verifikasiTautan, VAULT_ROOT } from "@/lib/vault";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSession();
  if (!user) return new NextResponse("Tidak berotorisasi", { status: 401 });

  const { id } = await params;
  const fileId = Number(id);
  if (!Number.isInteger(fileId)) return new NextResponse("ID tidak sah", { status: 400 });

  const vf = await db.vaultFile.findUnique({ where: { id: fileId } });
  if (!vf || vf.tenantId !== user.tenantId) return new NextResponse("Berkas tidak ditemukan", { status: 404 });
  if (vf.status === "diblokir") return new NextResponse("Berkas diblokir oleh kepatuhan", { status: 403 });

  const exp = req.nextUrl.searchParams.get("exp") ?? "";
  const sig = req.nextUrl.searchParams.get("sig") ?? "";
  if (!verifikasiTautan(vf.id, exp, sig)) {
    return new NextResponse("Tautan kedaluwarsa atau tanda tangan tidak sah", { status: 403 });
  }
  if (!vf.storageKey) return new NextResponse("Berkas tidak tersedia", { status: 404 });

  // Path traversal guard: storageKey berasal dari DB internal, tetap dinormalisasi.
  const abs = path.join(VAULT_ROOT, vf.storageKey);
  if (!abs.startsWith(VAULT_ROOT)) return new NextResponse("Path tidak sah", { status: 400 });

  try {
    const data = await fs.readFile(abs);
    const safeName = vf.fileName.replace(/["\r\n]/g, "").replace(/[\\/]/g, "_");
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": vf.mimeType,
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(data.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Berkas hilang dari penyimpanan", { status: 410 });
  }
}
