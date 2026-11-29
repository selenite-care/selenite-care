import { redirect } from "next/navigation";
import { isOneTimeConsultationEnabled } from "@/lib/settings";
import OneTimeConsultationClient from "./OneTimeConsultationClient";

export const dynamic = "force-dynamic";

export default async function OneTimeConsultationPage() {
  if (!(await isOneTimeConsultationEnabled())) redirect("/services");

  return <OneTimeConsultationClient />;
}
