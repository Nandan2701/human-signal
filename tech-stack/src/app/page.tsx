import { getExperimentState } from "@/lib/storage";
import { PreferenceStudioApp } from "@/components/PreferenceStudioApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialData = await getExperimentState();
  if (!initialData) {
    return null;
  }
  return <PreferenceStudioApp initialData={initialData} />;
}
