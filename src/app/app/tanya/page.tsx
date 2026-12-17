import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import TanyaClient from "./TanyaClient";

export const metadata = { title: "Tanya Data" };

export default async function TanyaPage() {
  await requireUser("tanya");
  return (
    <>
      <PageHeader
        title="Tanya Data (Ask MHUTU)"
        desc="Copilot analitik read-only: jawaban deterministik dari data tenant Anda, dengan sitasi record dan penolakan aman bila peran tidak berwenang."
      />
      <TanyaClient />
    </>
  );
}
