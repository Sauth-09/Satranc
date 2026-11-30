import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Beklenmeyen bir hata oluştu.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#12151A] text-gray-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#1C2129] border border-white/10 rounded-xl p-6 space-y-4">
            <h1 className="font-display text-xl font-semibold text-gray-100">
              Bir Sorun Oluştu
            </h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              Uygulama çalışırken beklenmeyen bir hata meydana geldi. Sayfayı yenileyerek tekrar
              deneyebilirsiniz.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full px-4 py-2 text-sm font-semibold text-[#12151A] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
