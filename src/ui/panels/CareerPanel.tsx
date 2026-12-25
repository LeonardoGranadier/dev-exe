import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { EQUIPMENT, formatMoney, purchaseBlocker, salaryFor, type Equipment } from '../../game/career';
import { careerFromXp } from '../../game/progression';
import { useGameStore } from '../../store/gameStore';

export function CareerPanel() {
  const { xp, money, reputation, ownedEquipment } = useGameStore(
    useShallow((s) => ({
      xp: s.xp,
      money: s.money,
      reputation: s.reputation,
      ownedEquipment: s.ownedEquipment,
    })),
  );
  const buyEquipment = useGameStore((s) => s.buyEquipment);
  const [error, setError] = useState<string | null>(null);
  const career = careerFromXp(xp);
  const owned = new Set(ownedEquipment);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-zinc-300">
          <span className="font-semibold text-sky-300">{career.title}</span>
          {career.nextTitle !== null && career.nextAt !== null
            ? ` · faltam ${career.nextAt - xp} XP para ${career.nextTitle}`
            : ' · cargo máximo'}
        </p>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.round(career.progress * 100)}%` }} />
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2">
        <Stat label="Saldo" value={formatMoney(money)} />
        <Stat label="Salário por dia" value={formatMoney(salaryFor(career.level))} />
        <Stat label="Reputação" value={String(reputation)} />
      </dl>

      <section aria-label="Loja de equipamentos" className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Loja de equipamentos</h3>
        <ul className="space-y-2">
          {EQUIPMENT.map((item) => (
            <EquipmentRow
              key={item.id}
              item={item}
              installed={owned.has(item.id)}
              blocker={purchaseBlocker(item, { owned: ownedEquipment, money, level: career.level })}
              onBuy={() => setError(buyEquipment(item.id))}
            />
          ))}
        </ul>
        {error !== null && (
          <p role="alert" className="text-xs text-rose-300">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-2">
      <dt className="text-[11px] text-zinc-500">{label}</dt>
      <dd className="mt-0.5 font-mono text-xs text-zinc-100">{value}</dd>
    </div>
  );
}

function EquipmentRow({
  item,
  installed,
  blocker,
  onBuy,
}: {
  item: Equipment;
  installed: boolean;
  blocker: string | null;
  onBuy: () => void;
}) {
  return (
    <li
      className={`flex items-start gap-2.5 rounded-lg border p-2.5 ${
        installed ? 'border-sky-500/40 bg-sky-500/5' : 'border-zinc-800 bg-zinc-900/40'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`text-sm font-medium ${installed ? 'text-zinc-100' : 'text-zinc-300'}`}>{item.name}</p>
          <span className="shrink-0 font-mono text-[11px] text-amber-300">{formatMoney(item.price)}</span>
        </div>
        <p className="text-xs text-zinc-400">{item.description}</p>
        {!installed && blocker !== null && <p className="mt-1 text-[11px] text-zinc-500">{blocker}</p>}
      </div>
      {installed ? (
        <span className="shrink-0 rounded px-2 py-1 text-[11px] text-sky-300">Instalado</span>
      ) : (
        <button
          type="button"
          disabled={blocker !== null}
          onClick={onBuy}
          className="shrink-0 rounded border border-sky-500/50 px-2 py-1 text-[11px] text-sky-200 transition-colors hover:bg-sky-500/10 disabled:cursor-not-allowed disabled:border-zinc-800 disabled:text-zinc-600 disabled:hover:bg-transparent"
        >
          Comprar
        </button>
      )}
    </li>
  );
}
