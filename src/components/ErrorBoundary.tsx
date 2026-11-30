import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#17191F] text-[#E8E5DC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#252B36] border border-[#F4C430]/50 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h1 className="font-display font-extrabold text-lg text-[#F4C430]">
              Yellow Bridgeth — Recuperação
            </h1>
            <p className="text-xs text-[#E8E5DC]/85 leading-relaxed">
              Ocorreu uma falha temporária na sessão. Podes recarregar o jogo mantendo o teu progresso guardado.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 rounded-xl bg-[#F4C430] text-[#17191F] font-bold text-sm hover:bg-[#f7d054] cursor-pointer"
            >
              Recarregar Jogo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
