import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth";
import { AuthLanding } from "@/components/AuthLanding";
import { StationDashboard } from "@/components/StationDashboard";

async function HomeContent() {
  const userId = await getSessionUserId();
  if (!userId) {
    return <AuthLanding />;
  }

 const rawStations = await prisma.station.findMany({
  where: { userId },
  orderBy: { createdAt: "desc" },
  select: {
    id: true,
    name: true,
    deviceKey: true,
    macAddress: true,
    provisioned: true,
    lastSeenAt: true,
  },
});

const stations = rawStations.map((s) => ({
  id: s.id,
  name: s.name ?? "wsclimate",
  deviceKey: s.deviceKey,
  macAddress: s.macAddress ?? "Pendente",
  provisioned: s.provisioned,
  lastSeenAt: s.lastSeenAt ? s.lastSeenAt.toISOString() : "Nunca",
}));

return <StationDashboard stations={stations} />;

}

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
            Carregando...
          </div>
        }
      >
        <HomeContent />
      </Suspense>
    </main>
  );
}