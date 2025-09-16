import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    // هر خطایی اتفاق بیفته این ستیت ست میشه
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 bg-rose-50 border border-rose-200 rounded-xl shadow-md text-rose-700">
          <h2 className="text-lg font-bold mb-2 flex items-center gap-2">
            😥 اوه! مشکلی پیش اومده
          </h2>
          <p className="text-sm mb-4">
            متأسفانه هنگام بارگذاری این بخش خطایی رخ داد.
          </p>
          <button
            onClick={this.handleReload}
            className="px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 transition-colors"
          >
            بارگذاری مجدد
          </button>
          {process.env.NODE_ENV === "development" && this.state.error && (
            <pre className="mt-4 p-2 bg-white border border-gray-200 rounded text-xs overflow-auto">
              {this.state.error.toString()}
              {"\n"}
              {this.state.errorInfo?.componentStack}
            </pre>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}
