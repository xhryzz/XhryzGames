import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ShieldCheck,
  RotateCcw,
  History,
  FileJson,
  AlertTriangle,
} from "lucide-react";
import type { SafetyStatus } from "../types";

interface SafetyViewProps {
  safety: SafetyStatus | null;
  creatingPoint: boolean;
  restoring: boolean;
  onCreateRestorePoint: (description?: string) => void;
  onRestoreFactory: () => void;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es-ES", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function SafetyView({
  safety,
  creatingPoint,
  restoring,
  onCreateRestorePoint,
  onRestoreFactory,
}: SafetyViewProps) {
  const prefersReduced = useReducedMotion();
  const [pointDesc, setPointDesc] = useState("");
  const [confirmRestore, setConfirmRestore] = useState(false);

  const handleRestoreClick = () => {
    if (!confirmRestore) {
      setConfirmRestore(true);
      return;
    }
    setConfirmRestore(false);
    onRestoreFactory();
  };

  return (
    <div className="h-full overflow-y-auto">
      {/* Header */}
      <div className="px-6 py-4 border-b border-hairline bg-chassis">
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">
          Seguridad y respaldo reversible
        </h1>
        <p className="text-[13px] text-ink/60 mt-0.5">
          Antes de modificar cualquier clave del Registro o plan de energía, XhryzGames guarda su estado exacto en disco para revertir todo en un clic.
        </p>
      </div>

      <div className="p-6 space-y-6">
        {/* Two Primary Hardware Safety Bays */}
        <div className="grid grid-cols-1 lg:grid-cols-2 border border-hairline divide-y lg:divide-y-0 lg:divide-x divide-hairline bg-bay/40">
          {/* Bay 1: Windows Restore Point */}
          <div className="p-5 space-y-3.5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <History className="w-4 h-4 text-nominal" />
              <span>Punto de Restauración de Windows</span>
            </div>
            <p className="text-[12px] text-ink/60 leading-relaxed">
              Crea un punto nativo de Protección del Sistema antes de aplicar cambios profundos en el Registro o la red.
            </p>

            <div className="flex gap-2">
              <input
                type="text"
                value={pointDesc}
                onChange={(e) => setPointDesc(e.target.value)}
                placeholder="Descripción opcional (ej. Antes de tweaks)"
                className="flex-1 bg-chassis border border-hairline px-3 py-2 text-[12px] text-ink placeholder:text-ink/35 focus:outline-none focus:border-nominal"
              />
              <motion.button
                type="button"
                disabled={creatingPoint || !safety?.is_admin}
                onClick={() => {
                  onCreateRestorePoint(pointDesc.trim() || undefined);
                  setPointDesc("");
                }}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                className="px-4 py-2 bg-nominal/15 hover:bg-nominal border border-nominal text-nominal hover:text-chassis font-medium text-[12px] transition-colors disabled:opacity-45 shrink-0"
              >
                {creatingPoint ? "Creando punto..." : "Crear punto"}
              </motion.button>
            </div>

            {!safety?.is_admin && (
              <div className="text-[11px] text-ignition">
                Necesitas abrir XhryzGames como Administrador para crear puntos de restauración.
              </div>
            )}
          </div>

          {/* Bay 2: Factory Reset */}
          <div className="p-5 space-y-3.5 bg-chassis/40">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <RotateCcw className="w-4 h-4 text-ignition" />
              <span>Restaurar valores de fábrica</span>
            </div>
            <p className="text-[12px] text-ink/60 leading-relaxed">
              Devuelve cada clave modificada a su valor original exacto (borrando las que no existían antes) y restablece tu plan de energía previo.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <motion.button
                type="button"
                disabled={
                  restoring ||
                  (!safety?.backed_up_keys_count &&
                    !safety?.original_power_plan_guid)
                }
                onClick={handleRestoreClick}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                className={`px-4 py-2 border font-medium text-[12px] flex items-center gap-2 transition-colors disabled:opacity-40 ${
                  confirmRestore
                    ? "bg-ignition border-ignition text-chassis"
                    : "bg-bay border-ignition/70 text-ignition hover:bg-ignition/15"
                }`}
              >
                {confirmRestore && <AlertTriangle className="w-3.5 h-3.5" />}
                <span>
                  {restoring
                    ? "Restaurando sistema..."
                    : confirmRestore
                    ? "Confirmar restauración total"
                    : "Restaurar sistema"}
                </span>
              </motion.button>

              {confirmRestore && !restoring && (
                <button
                  type="button"
                  onClick={() => setConfirmRestore(false)}
                  className="px-3 py-2 border border-hairline text-[12px] text-ink/70 hover:text-ink"
                >
                  Cancelar
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Local Backup Metadata */}
        <div className="border border-hairline bg-chassis/60 divide-y divide-hairline">
          <div className="px-4 py-2.5 bg-bay flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
              <FileJson className="w-4 h-4 text-nominal" />
              <span>Archivo de respaldo local</span>
            </div>
            <span className="font-mono text-[11px] text-ink/55">
              {safety?.backed_up_keys_count ?? 0} valores registrados
            </span>
          </div>

          <div className="px-4 py-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
            <div>
              <div className="text-ink/50">Ruta del respaldo JSON</div>
              <div className="font-mono text-[11px] text-ink/85 mt-0.5 break-all">
                {safety?.backup_path ?? "--"}
              </div>
            </div>
            <div>
              <div className="text-ink/50">Plan de energía original</div>
              <div className="font-mono text-[11px] text-ink/85 mt-0.5">
                {safety?.original_power_plan_name
                  ? `${safety.original_power_plan_name} (${safety.original_power_plan_guid})`
                  : "Sin cambios registrados aún"}
              </div>
            </div>
          </div>
        </div>

        {/* Restore Points History */}
        {safety && safety.restore_points.length > 0 && (
          <div className="border border-hairline bg-chassis/60">
            <div className="px-4 py-2.5 border-b border-hairline bg-bay flex items-center gap-2 text-[13px] font-medium text-ink">
              <ShieldCheck className="w-4 h-4 text-nominal" />
              <span>Puntos de restauración creados</span>
            </div>
            <div className="divide-y divide-hairline">
              {safety.restore_points.map((rp, i) => (
                <div
                  key={`${rp.created_at}-${i}`}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[12px]"
                >
                  <div>
                    <div className="font-medium text-ink">{rp.description}</div>
                    <div className="text-ink/55 mt-0.5">{rp.detail}</div>
                  </div>
                  <span className="font-mono text-[11px] text-ink/50 tabular-nums">
                    {formatDateTime(rp.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Registry Backup Inspector */}
        <div className="border border-hairline bg-chassis/60">
          <div className="px-4 py-2.5 border-b border-hairline bg-bay flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink">
              Claves del Registro respaldadas
            </span>
            <span className="font-mono text-[11px] text-ink/50">
              Valor original previo a XhryzGames
            </span>
          </div>

          {!safety || safety.registry_entries.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-ink/50">
              Todavía no se ha modificado ninguna clave del Registro. Al activar cualquier ajuste en «Ajustes», su estado original aparecerá aquí automáticamente.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono text-[11px]">
                <thead>
                  <tr className="border-b border-hairline text-ink/50 bg-bay/40">
                    <th className="py-2 px-4 font-normal">Colmena</th>
                    <th className="py-2 px-4 font-normal">Clave y valor</th>
                    <th className="py-2 px-4 font-normal">Estado original</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {safety.registry_entries.map((entry) => {
                    const origVal = !entry.existed
                      ? "No existía (se eliminará al restaurar)"
                      : entry.value_type === "DWORD"
                      ? `DWORD = ${entry.dword_value}`
                      : entry.value_type === "SZ"
                      ? `SZ = "${entry.string_value ?? ""}"`
                      : `BINARY (${entry.binary_value?.length ?? 0} B)`;
                    return (
                      <tr
                        key={`${entry.hive}\\${entry.subkey}::${entry.value_name}`}
                        className="hover:bg-bay/40"
                      >
                        <td className="py-2 px-4 text-nominal align-top">
                          {entry.hive}
                        </td>
                        <td className="py-2 px-4 text-ink/85 break-all align-top">
                          {entry.subkey}
                          <span className="text-ignition">
                            \{entry.value_name}
                          </span>
                        </td>
                        <td className="py-2 px-4 text-ink/65 align-top">
                          {origVal}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
