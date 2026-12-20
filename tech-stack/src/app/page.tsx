import { getStaticExperimentShell } from "@/lib/storage";
import { PreferenceStudioApp } from "@/components/PreferenceStudioApp";

export const dynamic = "force-static";

export default function HomePage() {
  const initialData = getStaticExperimentShell();
  if (!initialData) {
    return null;
  }
  return <PreferenceStudioApp initialData={initialData} />;
}
