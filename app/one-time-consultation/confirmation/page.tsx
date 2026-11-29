import { isOneTimeConsultationEnabled } from "@/lib/settings";
import ConfirmationClient from "./ConfirmationClient";

export const dynamic = "force-dynamic";

export default async function OneTimeConsultationConfirmationPage() {
  const enabled = await isOneTimeConsultationEnabled().catch((error) => {
    console.error("Unable to load consultation visibility:", error);
    return false;
  });

  return <ConfirmationClient enabled={enabled} />;
}
