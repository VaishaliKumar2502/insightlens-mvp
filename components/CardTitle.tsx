import type { ReactNode } from "react";

export function CardTitle({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
        {icon}
      </div>
      <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
    </div>
  );
}
