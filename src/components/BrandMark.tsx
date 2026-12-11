export function BrandMark({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div
        className={`flex items-center justify-center rounded-xl font-extrabold tracking-wider px-3 py-1.5 text-sm shadow-sm ${
          light
            ? 'bg-white text-unaj-900'
            : 'bg-gradient-to-br from-unaj-900 to-unaj-700 text-white'
        }`}
      >
        <span>UNAJ</span>
        <span className={`ml-1 h-1.5 w-1.5 rounded-full ${light ? 'bg-sky-500' : 'bg-sky-300'}`} />
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className={`text-sm font-bold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>
            SIGAD Docente
          </div>
          <div className={`text-[11px] font-medium ${light ? 'text-sky-100/85' : 'text-slate-500'}`}>
            Universidad Nacional de Juliaca
          </div>
        </div>
      )}
    </div>
  )
}
