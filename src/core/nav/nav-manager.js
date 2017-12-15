/**
 * NATRA Mobile - Navigation Manager
 * Handles hardware back button behavior and app lifecycle
 */

const getPlugins = () => window.Capacitor?.Plugins || {};
const App = getPlugins().App;

// App configuration
const CONFIG = {
  HOME_PATH: 'dashboard.html',
  LOGIN_PATH: 'login.html',
  SPLASH_PATH: 'index.html'
};

let lastBackPressTime = 0;

const NavManager = {
  /**
   * Initialize hardware back button listener
   */
  async init() {
    if (!App) {
      console.warn('[NavManager] App plugin not available');
      return;
    }

    console.log('[NavManager] Initializing hardware back button listener');

    await App.addListener('backButton', async (data) => {
      const path = window.location.pathname;
      const fileName = path.split('/').pop() || 'index.html';

      console.log('[NavManager] Back button pressed on:', fileName);

      // Check if a modal or popup is currently open on the page
      const openModal = document.querySelector('.modal:not(.hidden), #employee-detail-modal:not(.hidden), #pw-modal-overlay:not(.hidden), #privacy-modal-overlay:not(.hidden), #info-modal-overlay:not(.hidden)');
      if (openModal) {
        if (typeof window.closeEmployeeDetailModal === 'function') {
          window.closeEmployeeDetailModal();
          return;
        }
        openModal.classList.add('hidden');
        return;
      }

      // 1. If on Dashboard or Root: Do double-tap to exit OR minimize to prevent closing background GPS
      if (fileName === CONFIG.HOME_PATH || fileName === CONFIG.SPLASH_PATH || fileName === CONFIG.LOGIN_PATH) {
        const now = Date.now();
        if (now - lastBackPressTime < 2000) {
          // Double press within 2 seconds: minimize app instead of killing process
          if (App.minimizeApp) {
            await App.minimizeApp();
          } else {
            await App.exitApp();
          }
        } else {
          lastBackPressTime = now;
          if (window.showToast) {
            window.showToast('Tekan sekali lagi untuk keluar aplikasi', 'info');
          } else {
            // Check if Toast or alert helper available
            console.log('Tekan sekali lagi untuk keluar');
          }
        }
        return;
      }

      // 2. If on subpages (e.g., /pages/payroll.html, /pages/profile.html, /pages/attendance.html, etc.)
      // Navigate back in history smoothly or redirect to Dashboard without force-closing app
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = CONFIG.HOME_PATH;
      }
    });

    // Listen for deep links (e.g. from App Shortcuts)
    await App.addListener('appUrlOpen', async (data) => {
      console.log('[NavManager] App URL Opened:', data.url);
      if (data.url.includes('natra://shortcut/gps')) {
         const path = window.location.pathname;
         const fileName = path.split('/').pop() || 'index.html';
         
         if (fileName === CONFIG.HOME_PATH) {
            window.dispatchEvent(new CustomEvent('shortcut:gps'));
         } else {
            localStorage.setItem('pending_shortcut', 'gps');
            window.location.href = CONFIG.HOME_PATH;
         }
      }
    });
  }
};

// Auto-initialize
document.addEventListener('DOMContentLoaded', () => {
  NavManager.init();
});

export { NavManager };
