"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { DibujoPieza } from "@/components/DibujoPieza";
import { Miniatura } from "@/components/Miniatura";
import { anadirRapido, deshacerRapido } from "@/app/acciones";
import { buscarPiezas } from "@/app/anadir/buscar";
import { gruposDeForma, type Grupo } from "@/app/anadir/grupos";
import { COLORES, FORMAS, buscarColor, buscarPieza, type Color, type FormaId } from "@/lib/catalogo";
import { normalizarUbicacion } from "@/lib/ubicacion";
import { vistaDesdeRb, type DatosRb } from "@/lib/vista";

const ELEGIDO = "border-brick bg-brick-soft";
const NORMAL = "border-line bg-card";

// Lo que se recuerda en este navegador entre visitas (si el navegador lo permite).
const CLAVE_CAJA = "rapido:caja";
const CLAVE_PIEZAS = "rapido:piezas";
const CLAVE_COLORES = "rapido:colores";
const MAX_RECIENTES_PIEZAS = 12;
const MAX_RECIENTES_COLORES = 10;

function leerGuardado<T>(clave: string, porDefecto: T): T {
  try {
    const texto = localStorage.getItem(clave);
    return texto ? (JSON.parse(texto) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}

function guardar(clave: string, valor: unknown) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Sin almacenamiento: no pasa nada, solo no se recuerda.
  }
}

type Resultados = { piezas: DatosRb[]; hayMas: boolean };
type Ultimo = { id: number; creada: boolean; sumadas: number; texto: string };

export function ModoRapido({ ubicaciones, misColores }: { ubicaciones: string[]; misColores: string[] }) {
  // ---------- Caja (se fija una vez para todas las piezas) ----------
  const [caja, setCaja] = useState("");
  const [escribiendoCaja, setEscribiendoCaja] = useState(false);
  const [cajaNueva, setCajaNueva] = useState("");
  const [listaCajas, setListaCajas] = useState(ubicaciones);

  // ---------- Recientes ----------
  const [piezasRecientes, setPiezasRecientes] = useState<DatosRb[]>([]);
  const [coloresRecientes, setColoresRecientes] = useState<string[]>([]);

  useEffect(() => {
    // Se lee al abrir (en el servidor no hay localStorage).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCaja(leerGuardado(CLAVE_CAJA, ""));
    setPiezasRecientes(leerGuardado<DatosRb[]>(CLAVE_PIEZAS, []));
    setColoresRecientes(leerGuardado<string[]>(CLAVE_COLORES, []));
  }, []);

  function elegirCaja(codigo: string) {
    setCaja(codigo);
    guardar(CLAVE_CAJA, codigo);
  }

  function confirmarCajaNueva() {
    const codigo = normalizarUbicacion(cajaNueva);
    if (codigo === false) {
      setAviso({ texto: "El código solo puede tener letras, números y guiones (ej.: C3-B01).", error: true });
      return;
    }
    if (codigo && !listaCajas.includes(codigo)) setListaCajas((l) => [...l, codigo]);
    elegirCaja(codigo ?? "");
    setEscribiendoCaja(false);
    setCajaNueva("");
  }

  // ---------- Buscar piezas ----------
  const [busqueda, setBusqueda] = useState("");
  const [formaId, setFormaId] = useState<FormaId>();
  const [grupo, setGrupo] = useState<Grupo>();
  const [resultados, setResultados] = useState<Resultados>({ piezas: [], hayMas: false });
  const [pagina, setPagina] = useState(1);
  const [cargando, setCargando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState<string>();
  const ultimaPeticion = useRef(0);
  const temporizador = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function cargar(categorias: number[], texto: string, pag: number) {
    const n = ++ultimaPeticion.current;
    setCargando(true);
    setErrorBusqueda(undefined);
    const r = await buscarPiezas(categorias, texto, pag);
    if (n !== ultimaPeticion.current) return;
    setCargando(false);
    if (r.error) setErrorBusqueda(r.error);
    setPagina(pag);
    setResultados((antes) => (pag === 1 ? r : { piezas: [...antes.piezas, ...r.piezas], hayMas: r.hayMas }));
  }

  function escribir(texto: string) {
    setBusqueda(texto);
    clearTimeout(temporizador.current);
    if (texto.trim()) {
      temporizador.current = setTimeout(() => cargar([], texto, 1), 350);
    } else {
      ultimaPeticion.current++;
      setCargando(false);
      if (grupo) void cargar(grupo.ids, "", 1);
      else setResultados({ piezas: [], hayMas: false });
    }
  }

  function elegirForma(id: FormaId) {
    setFormaId(id);
    const grupos = gruposDeForma(id);
    if (grupos.length === 1) elegirGrupo(grupos[0]);
    else {
      setGrupo(undefined);
      ultimaPeticion.current++;
      setResultados({ piezas: [], hayMas: false });
    }
  }

  function elegirGrupo(g: Grupo) {
    setGrupo(g);
    void cargar(g.ids, "", 1);
  }

  // ---------- Pieza abierta (hoja de abajo) ----------
  const [abierta, setAbierta] = useState<DatosRb>();
  const [colorId, setColorId] = useState("");
  const [cantidad, setCantidad] = useState(1);
  const [verTodos, setVerTodos] = useState(false);
  const [guardando, empezar] = useTransition();

  function abrir(p: DatosRb) {
    setAbierta(p);
    setAviso(undefined);
    setCantidad(1);
    setVerTodos(false);
    // Empieza con el último color usado: suele repetirse.
    setColorId(coloresRecientes[0] ?? "");
  }

  // ---------- Resultado de guardar ----------
  const [aviso, setAviso] = useState<{ texto: string; error: boolean; deshacer?: Ultimo }>();
  const [sesion, setSesion] = useState({ piezas: 0, veces: 0 });
  const temporizadorAviso = useRef<ReturnType<typeof setTimeout>>(undefined);

  function mostrarAviso(a: typeof aviso) {
    setAviso(a);
    clearTimeout(temporizadorAviso.current);
    temporizadorAviso.current = setTimeout(() => setAviso(undefined), 6000);
  }

  function guardarPieza(seguir: boolean) {
    if (!abierta) return;
    const pieza = abierta;
    const color = colorId;
    const n = cantidad;
    const destino = caja;
    const datos = new FormData();
    datos.set("pieza", vistaDesdeRb(pieza).clave);
    datos.set("color", color);
    datos.set("cantidad", String(n));
    datos.set("ubicacion", destino);

    empezar(async () => {
      const r = await anadirRapido(datos);
      if ("error" in r) {
        mostrarAviso({ texto: r.error, error: true });
        return;
      }
      // Recordar pieza y color para la próxima.
      const piezas = [pieza, ...piezasRecientes.filter((p) => p.part_num !== pieza.part_num)].slice(
        0,
        MAX_RECIENTES_PIEZAS,
      );
      setPiezasRecientes(piezas);
      guardar(CLAVE_PIEZAS, piezas);
      if (color) {
        const colores = [color, ...coloresRecientes.filter((c) => c !== color)].slice(0, MAX_RECIENTES_COLORES);
        setColoresRecientes(colores);
        guardar(CLAVE_COLORES, colores);
      }
      setSesion((s) => ({ piezas: s.piezas + n, veces: s.veces + 1 }));

      const nombreColor = buscarColor(color)?.nombre ?? "sin color";
      const texto = `+${n} ${pieza.medida ?? pieza.categoria} ${nombreColor.toLowerCase()} → ${destino || "Sin ordenar"} (ahora ${r.total})`;
      mostrarAviso({ texto, error: false, deshacer: { id: r.id, creada: r.creada, sumadas: r.sumadas, texto } });

      if (seguir) setCantidad(1);
      else setAbierta(undefined);
    });
  }

  function deshacer(u: Ultimo) {
    empezar(async () => {
      const r = await deshacerRapido(u.id, u.creada, u.sumadas);
      if (r.error) mostrarAviso({ texto: r.error, error: true });
      else {
        setSesion((s) => ({ piezas: Math.max(0, s.piezas - u.sumadas), veces: Math.max(0, s.veces - 1) }));
        mostrarAviso({ texto: "Deshecho.", error: false });
      }
    });
  }

  // ---------- Colores para la hoja ----------
  const color = buscarColor(colorId);
  const vistosColores = new Set<string>();
  const coloresRapidos: Color[] = [];
  for (const id of [...coloresRecientes, ...misColores]) {
    const c = buscarColor(id);
    if (c && !vistosColores.has(c.id)) {
      vistosColores.add(c.id);
      coloresRapidos.push(c);
    }
  }
  const coloresHoja = verTodos || coloresRapidos.length === 0 ? COLORES : coloresRapidos;

  const buscando = busqueda.trim() !== "";
  const grupos = formaId ? gruposDeForma(formaId) : [];

  const tarjeta = (p: DatosRb) => (
    <button
      key={p.part_num}
      type="button"
      onClick={() => abrir(p)}
      className={`flex flex-col items-center gap-1 rounded-[10px] border p-1.5 text-center ${abierta?.part_num === p.part_num ? ELEGIDO : NORMAL}`}
    >
      <Miniatura vista={vistaDesdeRb(p)} tamano={72} />
      <span className="font-display text-sm font-bold leading-tight">{p.medida ?? "—"}</span>
      <span className="line-clamp-2 text-[10px] leading-tight text-ink/70">{p.nombre_en}</span>
    </button>
  );

  return (
    <>
      {/* Caja fija para todo lo que se añada */}
      <section className="sticky top-[60px] z-[5] border-b border-line bg-fog/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink/70">Todo va a:</h2>
          {sesion.veces > 0 && (
            <span className="font-mono text-xs text-ink/60">
              {sesion.piezas} {sesion.piezas === 1 ? "pieza" : "piezas"} añadidas
            </span>
          )}
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => elegirCaja("")}
            aria-pressed={caja === ""}
            className={`h-10 shrink-0 rounded-full border px-4 text-sm font-medium text-brick ${caja === "" ? ELEGIDO : NORMAL}`}
          >
            Sin ordenar
          </button>
          {listaCajas.map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => elegirCaja(u)}
              aria-pressed={caja === u}
              className={`h-10 shrink-0 rounded-full border px-4 font-mono text-sm ${caja === u ? ELEGIDO : NORMAL}`}
            >
              {u}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setEscribiendoCaja((v) => !v)}
            className="h-10 shrink-0 rounded-full border border-dashed border-ink/40 bg-card px-4 text-sm font-medium"
          >
            + Otra
          </button>
        </div>
        {escribiendoCaja && (
          <div className="mt-2 flex gap-2">
            <input
              value={cajaNueva}
              onChange={(e) => setCajaNueva(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && confirmarCajaNueva()}
              placeholder="C3-B01"
              autoFocus
              autoCapitalize="characters"
              autoComplete="off"
              aria-label="Código de la caja nueva"
              className="h-11 min-w-0 flex-1 rounded-[10px] border border-line bg-card px-3 font-mono uppercase outline-none focus:border-brick"
            />
            <button
              type="button"
              onClick={confirmarCajaNueva}
              className="h-11 rounded-[10px] bg-ink px-4 text-sm font-semibold text-white"
            >
              Usar
            </button>
          </div>
        )}
      </section>

      <div className="space-y-6 px-4 pt-4 pb-40">
        <label className="block">
          <span className="sr-only">Buscar pieza</span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => escribir(e.target.value)}
            placeholder="Buscar: 2x4, 3001, clip…"
            className="h-12 w-full rounded-[10px] border border-line bg-card px-4 text-base outline-none focus:border-brick"
          />
        </label>

        {!buscando && piezasRecientes.length > 0 && (
          <section>
            <h2 className="font-display text-lg font-bold">Últimas que has usado</h2>
            <div className="mt-3 grid grid-cols-4 gap-2">{piezasRecientes.map(tarjeta)}</div>
          </section>
        )}

        {!buscando && (
          <section>
            <h2 className="font-display text-lg font-bold">¿A cuál se parece?</h2>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {FORMAS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => elegirForma(f.id)}
                  aria-pressed={f.id === formaId}
                  className={`flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-[10px] border p-1 ${f.id === formaId ? ELEGIDO : NORMAL}`}
                >
                  <DibujoPieza dibujo={buscarPieza(f.icono)!.dibujo} tamano={40} />
                  <span className="text-sm font-medium">{f.nombre}</span>
                </button>
              ))}
            </div>
            {grupos.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {grupos.map((g) => (
                  <button
                    key={g.nombre}
                    type="button"
                    onClick={() => elegirGrupo(g)}
                    aria-pressed={g.nombre === grupo?.nombre}
                    className={`min-h-10 rounded-full border px-3 py-1.5 text-left text-sm font-medium ${g.nombre === grupo?.nombre ? ELEGIDO : NORMAL}`}
                  >
                    {g.nombre}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {(buscando || grupo) && (
          <section>
            {buscando && <h2 className="font-display text-lg font-bold">Resultados</h2>}
            {resultados.piezas.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">{resultados.piezas.map(tarjeta)}</div>
            )}
            {cargando && <p className="mt-3 text-sm text-ink/60">Buscando…</p>}
            {!cargando && errorBusqueda && (
              <p role="alert" className="mt-3 rounded-[10px] border border-brick bg-brick-soft p-3 text-sm text-brick">
                {errorBusqueda}
              </p>
            )}
            {!cargando && !errorBusqueda && resultados.piezas.length === 0 && (
              <p className="mt-3 text-sm text-ink/70">No hay ninguna pieza con eso.</p>
            )}
            {!cargando && resultados.hayMas && (
              <button
                type="button"
                onClick={() => cargar(buscando ? [] : (grupo?.ids ?? []), busqueda, pagina + 1)}
                className="mt-3 h-12 w-full rounded-[10px] border border-line bg-card font-semibold"
              >
                Ver más piezas
              </button>
            )}
          </section>
        )}
      </div>

      {/* Aviso de lo último guardado, con Deshacer */}
      {aviso && !abierta && (
        <div className="fixed inset-x-0 bottom-4 z-30 px-4">
          <div
            role="status"
            className={`mx-auto flex w-full max-w-[358px] items-center gap-3 rounded-[10px] px-4 py-3 text-sm text-white ${aviso.error ? "bg-brick" : "bg-ink"}`}
          >
            <span className="min-w-0 flex-1">{aviso.texto}</span>
            {aviso.deshacer && (
              <button
                type="button"
                onClick={() => deshacer(aviso.deshacer!)}
                disabled={guardando}
                className="h-9 shrink-0 rounded-[8px] border border-white/40 px-3 font-semibold"
              >
                Deshacer
              </button>
            )}
          </div>
        </div>
      )}

      {/* Hoja de abajo: color + cantidad + guardar */}
      {abierta && (
        <>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => setAbierta(undefined)}
            className="fixed inset-0 z-20 bg-ink/30"
          />
          <div className="fixed inset-x-0 bottom-0 z-30 max-h-[85vh] overflow-y-auto rounded-t-[16px] border-t border-line bg-card">
            <div className="mx-auto w-full max-w-[390px] space-y-4 px-4 pt-4 pb-5">
              <div className="flex items-center gap-3">
                <Miniatura vista={vistaDesdeRb(abierta)} color={color} tamano={64} />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-xl font-bold leading-tight">{abierta.medida ?? abierta.categoria}</p>
                  <p className="line-clamp-2 text-xs leading-tight text-ink/60">{abierta.nombre_en}</p>
                  <p className="mt-0.5 text-xs text-ink/70">
                    → <span className="font-mono">{caja || "Sin ordenar"}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAbierta(undefined)}
                  aria-label="Cerrar"
                  className="flex h-10 w-10 items-center justify-center rounded-[10px] text-xl text-ink/60"
                >
                  ×
                </button>
              </div>

              {aviso && (
                <p
                  role="status"
                  className={`rounded-[10px] px-3 py-2 text-sm ${aviso.error ? "border border-brick bg-brick-soft text-brick" : "bg-fog text-ink"}`}
                >
                  {aviso.error ? aviso.texto : `✓ ${aviso.texto}`}
                </p>
              )}

              <section>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-ink/70">Color</h3>
                  {coloresRapidos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setVerTodos((v) => !v)}
                      className="text-sm font-semibold text-brick underline underline-offset-2"
                    >
                      {verTodos ? "Ver solo los míos" : "Ver todos"}
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-6 gap-1.5">
                  <BotonColor nombre="Sin color" activo={colorId === ""} onClick={() => setColorId("")}>
                    <span className="h-7 w-7 rounded-full border-2 border-dashed border-ink/30" />
                  </BotonColor>
                  {coloresHoja.map((c) => (
                    <BotonColor key={c.id} nombre={c.nombre} activo={c.id === colorId} onClick={() => setColorId(c.id)}>
                      <span
                        className={`h-7 w-7 rounded-full ${c.otro ? "border-2 border-dashed border-ink/40" : "border border-ink/20"}`}
                        style={{ backgroundColor: c.hex, opacity: c.transparente ? 0.7 : 1 }}
                      />
                    </BotonColor>
                  ))}
                </div>
              </section>

              <section>
                <h3 className="text-sm font-semibold text-ink/70">Cuántas</h3>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCantidad((n) => Math.max(1, n - 1))}
                    aria-label="Una menos"
                    className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-line bg-card text-2xl"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={9999}
                    value={cantidad}
                    onChange={(e) => setCantidad(Math.max(1, Math.min(9999, Math.floor(Number(e.target.value) || 1))))}
                    aria-label="Cantidad"
                    className="h-12 w-20 rounded-[10px] border border-line bg-card text-center font-mono text-xl outline-none focus:border-brick"
                  />
                  <button
                    type="button"
                    onClick={() => setCantidad((n) => Math.min(9999, n + 1))}
                    aria-label="Una más"
                    className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-line bg-card text-2xl"
                  >
                    +
                  </button>
                  {[5, 10].map((extra) => (
                    <button
                      key={extra}
                      type="button"
                      onClick={() => setCantidad((n) => Math.min(9999, n + extra))}
                      className="h-12 flex-1 rounded-[10px] border border-line bg-card font-mono text-sm"
                    >
                      +{extra}
                    </button>
                  ))}
                </div>
              </section>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => guardarPieza(true)}
                  disabled={guardando}
                  className="h-14 flex-1 rounded-[10px] border border-brick bg-card text-sm font-semibold text-brick disabled:opacity-60"
                >
                  Guardar y otro color
                </button>
                <button
                  type="button"
                  onClick={() => guardarPieza(false)}
                  disabled={guardando}
                  className="h-14 flex-[1.3] rounded-[10px] bg-brick text-lg font-semibold text-white disabled:opacity-60"
                >
                  {guardando ? "Guardando…" : "Guardar"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function BotonColor({
  nombre,
  activo,
  onClick,
  children,
}: {
  nombre: string;
  activo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      aria-label={nombre}
      title={nombre}
      className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 rounded-[10px] border px-0.5 py-1 ${activo ? ELEGIDO : NORMAL}`}
    >
      {children}
      <span className="line-clamp-2 text-center text-[9px] leading-tight">{nombre}</span>
    </button>
  );
}
