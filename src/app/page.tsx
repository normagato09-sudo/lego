import Link from "next/link";
import { Suspense } from "react";
import { CabeceraApp } from "@/components/CabeceraApp";
import { ListaPiezas } from "@/components/ListaPiezas";
import { leerPiezas, type FilaPieza } from "@/lib/piezas";

async function Lista({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  // ?ubicacion=C2-B03 (o "sin") llega al tocar una bolsa en Cajas.
  const { ubicacion } = await searchParams;
  let filas: FilaPieza[] | null = null;
  try {
    filas = await leerPiezas();
  } catch (e) {
    console.error("No se pudieron leer las piezas", e);
  }
  if (!filas) {
    return (
      <p role="alert" className="m-4 rounded-[10px] border border-brick bg-brick-soft p-3 text-sm text-brick">
        No se pudieron cargar las piezas. Revisa la conexión y recarga la página.
      </p>
    );
  }
  const filtro = typeof ubicacion === "string" && ubicacion ? ubicacion.toUpperCase() : undefined;
  return (
    <ListaPiezas
      key={filtro ?? "todas"}
      filas={filas}
      ubicacionInicial={filtro === "SIN" ? "sin" : filtro}
    />
  );
}

export default function Home(props: PageProps<"/">) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-[390px]">
      <CabeceraApp activa="piezas" />
      <Suspense fallback={<p className="px-4 pt-6 text-sm text-ink/60">Cargando piezas…</p>}>
        <Lista searchParams={props.searchParams} />
      </Suspense>
      <div className="fixed bottom-5 left-1/2 z-10 flex -translate-x-1/2 gap-2">
        <Link
          href="/rapido"
          className="flex h-14 items-center gap-2 rounded-full border border-brick bg-card px-5 text-base font-semibold text-brick"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
          </svg>
          Rápido
        </Link>
        <Link
          href="/anadir"
          className="flex h-14 items-center gap-2 rounded-full bg-brick px-6 text-base font-semibold text-white"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Añadir pieza
        </Link>
      </div>
    </div>
  );
}
