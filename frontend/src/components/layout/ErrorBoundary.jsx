import React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'خطای غیرمنتظره در نمایش رابط کاربری رخ داد.',
    }
  }

  componentDidCatch(error, info) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('ModirYar UI ErrorBoundary:', error, info?.componentStack)
    }
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' })
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#f4f6f9] flex items-center justify-center p-6 text-slate-900"
        >
          <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 shadow-sm p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-base font-semibold text-slate-900">
                خطایی در نمایش این بخش رخ داد
              </h1>
              <p className="text-xs text-slate-600 leading-6">
                اطلاعات شما در سرور محفوظ است. برای ادامه، صفحه را مجدداً بارگذاری کنید.
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              بارگذاری مجدد سامانه
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
