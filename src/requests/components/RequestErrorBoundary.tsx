import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class RequestErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Beklenmeyen bir hata oluştu.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Talep Yönetimi hata sınırı yakaladı:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Talep verileri işlenirken bir sorun oluştu. Lütfen tekrar deneyin.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Bu işlem için yetkiniz bulunmuyor veya oturumunuzun doğrulanması gerekiyor.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Günlük veritabanı işlem kotası doldu. Lütfen daha sonra tekrar deneyin.';
      }

      return (
        <div className="max-w-xl mx-auto my-12 p-6 bg-white rounded-2xl border border-rose-200 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">Bir sorun oluştu</h3>
            <p className="text-xs text-slate-600">{friendly}</p>
          </div>
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tekrar Dene</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
