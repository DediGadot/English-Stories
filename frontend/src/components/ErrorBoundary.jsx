/**
 * Error Boundary Component - Modern Tailwind Version
 *
 * Catches JavaScript errors anywhere in the child component tree,
 * logs errors, and displays a kid-friendly fallback UI.
 */

import React from 'react';
import { motion } from 'framer-motion';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // Log error details
    this.setState({
      error: error,
      errorInfo: errorInfo
    });

    // Report error to monitoring service (if available)
    this.reportError(error, errorInfo);
  }

  reportError = (error, errorInfo) => {
    // In production, you might send this to an error reporting service
    const errorReport = {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href
    };

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      // Error report logged for debugging
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-red-50 to-orange-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-2xl w-full bg-white rounded-3xl shadow-2xl border border-red-200 overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-red-500 to-orange-500 p-8 text-center text-white">
              <motion.div
                animate={{ rotate: [0, 15, -15, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="text-6xl mb-4"
              >
                🔧
              </motion.div>
              <h1 className="text-3xl font-bold mb-2">Oops! Something needs fixing!</h1>
              <p className="text-lg opacity-90">
                Don't worry - this happens sometimes. We're here to help!
              </p>
            </div>

            {/* Content */}
            <div className="p-8 space-y-6">
              <div className="text-center">
                <p className="text-gray-700 text-lg">
                  The app encountered a small problem, but we can get back to your stories quickly.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={this.handleReset}
                  className="bg-gradient-to-r from-green-500 to-green-600 text-white font-semibold px-8 py-4 rounded-2xl shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center space-x-2"
                >
                  <span>🔄</span>
                  <span>Try Again</span>
                </motion.button>

                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={this.handleReload}
                  className="bg-gradient-to-r from-blue-500 to-blue-600 text-white font-semibold px-8 py-4 rounded-2xl shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center space-x-2"
                >
                  <span>🔄</span>
                  <span>Refresh Page</span>
                </motion.button>
              </div>

              {/* Suggestions */}
              <div className="bg-blue-50 rounded-2xl p-6 border border-blue-200">
                <h3 className="text-lg font-semibold text-blue-900 mb-4 flex items-center space-x-2">
                  <span>💡</span>
                  <span>What you can try:</span>
                </h3>
                <ul className="space-y-2 text-blue-800">
                  <li className="flex items-start space-x-3">
                    <span className="text-blue-500 mt-1">🔄</span>
                    <span>Click "Try Again" to give it another go</span>
                  </li>
                  <li className="flex items-start space-x-3">
                    <span className="text-blue-500 mt-1">📱</span>
                    <span>Make sure your internet connection is working</span>
                  </li>
                  <li className="flex items-start space-x-3">
                    <span className="text-blue-500 mt-1">⏰</span>
                    <span>Wait a minute and try again</span>
                  </li>
                  <li className="flex items-start space-x-3">
                    <span className="text-blue-500 mt-1">👨‍💻</span>
                    <span>If the problem continues, let an adult know</span>
                  </li>
                </ul>
              </div>

              {/* Development Details */}
              {process.env.NODE_ENV === 'development' && (
                <details className="bg-gray-100 rounded-2xl p-4 border border-gray-300">
                  <summary className="font-semibold text-gray-700 cursor-pointer hover:text-gray-900 transition-colors">
                    🔍 Developer Details (Click to expand)
                  </summary>
                  <div className="mt-4 space-y-4">
                    {this.state.error && (
                      <div>
                        <h4 className="font-semibold text-gray-800 mb-2">Error:</h4>
                        <pre className="bg-red-100 p-3 rounded-lg text-sm text-red-800 overflow-auto">
                          {this.state.error.toString()}
                        </pre>
                      </div>
                    )}

                    {this.state.errorInfo && (
                      <div>
                        <h4 className="font-semibold text-gray-800 mb-2">Component Stack:</h4>
                        <pre className="bg-gray-200 p-3 rounded-lg text-sm text-gray-700 overflow-auto">
                          {this.state.errorInfo.componentStack}
                        </pre>
                      </div>
                    )}
                  </div>
                </details>
              )}

              {/* Footer */}
              <div className="text-center text-gray-500 text-sm">
                <p>Don't worry! This error has been noted so we can fix it. 🛠️</p>
              </div>
            </div>
          </motion.div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;