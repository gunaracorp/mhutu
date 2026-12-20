import { PrismaClient } from "@prisma/client";
const url = process.argv[2];
const db = new PrismaClient({ datasources: { db: { url } } });
const t0 = Date.now();
const jobs = [];
for (let i = 0; i < 10; i++) {
  jobs.push(db.$transaction(async (tx) => {
    await tx.auditEvent.count();
    await new Promise(r => setTimeout(r, 50));
    return i;
  }, { timeout: 90000 }));
}
const res = await Promise.allSettled(jobs);
const ok = res.filter(r => r.status === "fulfilled").length;
console.log(`durasi=${Date.now() - t0}ms ok=${ok}/10`);
for (const r of res) if (r.status === "rejected") console.log("REJECT:", String(r.reason).slice(0, 80));
await db.$disconnect();
