import React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Ocurrió un error inesperado al renderizar la interfaz.',
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[SIGAD ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f4f7fb] p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white shadow-lg p-7 text-center space-y-4">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
              <AlertTriangle size={24} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-unaj-600">
                SIGAD · Universidad Nacional de Juliaca
              </p>
              <h1 className="mt-1 text-lg font-extrabold text-slate-900">
                No se pudo mostrar esta vista
              </h1>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Se detectó un error inesperado en la interfaz. Tus datos guardados en el servidor están seguros.
              </p>
            </div>
            {this.state.errorMessage && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-500 font-mono break-words">
                {this.state.errorMessage}
              </div>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white text-sm font-semibold py-2.5 px-4 transition"
            >
              <RotateCcw size={15} />
              <span>Recargar plataforma</span>
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
