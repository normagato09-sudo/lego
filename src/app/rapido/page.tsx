import { Suspense } from "react";
import { CabeceraVolver } from "@/components/Cabecera";
import { coloresUsados, ubicacionesUsadas } from "@/lib/piezas";
import { exigirSesion } from "@/lib/sesion";
import { ModoRapido } from "./ModoRapido";

export const metadata = { title: "Modo rápido · LEGO Inventario" };

async function Contenido() {
  await exigirSesion();
  const [ubicaciones, misColores] = await Promise.all([ubicacionesUsadas(), coloresUsados()]);
  return <ModoRapido ubicaciones={ubicaciones} misColores={misColores} />;
}

export default function Page() {
  return (
    <div className="mx-auto min-h-screen w-full max-w-[390px]">
      <CabeceraVolver titulo="Modo rápido" volverA="/" />
      <Suspense fallback={<p className="px-4 pt-6 text-sm text-ink/60">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </div>
  );
}
