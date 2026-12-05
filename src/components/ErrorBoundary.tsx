import React, { Component, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
      message: error.message || 'Ralat tidak dijangka telah berlaku.',
    };
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF7EE] text-[#231B15] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#FFFDF8] border border-[#DFD2B8] rounded-2xl p-8 shadow-sm">
            <div className="flex items-center gap-3 text-[#9F2B2B] mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="font-display text-2xl font-semibold">Gangguan Sistem Pintar Jawi</h2>
            </div>
            <p className="text-sm text-[#6B5B4B] leading-relaxed mb-6">
              Maaf, berlaku gangguan semasa memproses data pembelajaran. Anda boleh memuatkan semula paparan ini untuk meneruskan sesi pembelajaran anda.
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#145A43] text-white text-sm font-semibold hover:bg-[#0E4432] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Cuba Semula
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
