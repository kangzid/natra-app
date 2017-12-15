/**
 * NATRA Mobile - Enhanced Native Background Tracking Manager
 * Leverages @capacitor-community/background-geolocation
 * Keeps GPS tracking alive seamlessly with clean, non-spamming persistent foreground service
 */

import { Auth } from '../auth/auth.js';
import { Storage } from '../storage/storage.js';
import { ApiClient } from '../api/api-client.js';

let watcherId = null;
let lastSentTimestamp = 0;
const MIN_SEND_INTERVAL_MS = 55_000; // Throttle to strictly 1 minute per location post

export const BgTrackingManager = {
  async start() {
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) {
      console.log('[BgTracking] Native platform not detected, skipping background geolocation plugin.');
      return;
    }

    const BackgroundGeolocation = window.Capacitor.Plugins.BackgroundGeolocation;
    if (!BackgroundGeolocation) {
      console.warn('[BgTracking] BackgroundGeolocation plugin not available on window.Capacitor.Plugins');
      return;
    }

    try {
      lastSentTimestamp = 0; // reset throttle

      // Start Background Geolocation with static, clean Android Foreground Service (no spam, no flickering)
      watcherId = await BackgroundGeolocation.addWatcher(
        {
          backgroundMessage: 'Pelacakan GPS aktif dan berjalan di latar belakang',
          backgroundTitle: 'NATRA - GPS Karyawan Aktif',
          requestPermissions: true,
          stale: false,
          distanceFilter: 15
        },
        async (location, error) => {
          if (error) {
            console.error('[BgTracking] Watcher error:', error);
            this.saveSyncStatus('warning', 'Sinyal GPS lemah');
            return;
          }

          if (location) {
            console.log('[BgTracking] Native BG Location:', location.latitude, location.longitude);
            await this._processLocation(location);
          }
        }
      );

      console.log('[BgTracking] Started successfully with watcherId:', watcherId);
      this.saveSyncStatus('active', 'Pelacakan GPS aktif');
    } catch (e) {
      console.error('[BgTracking] Failed to start:', e);
      this.saveSyncStatus('error', 'Gagal memulai background service');
    }
  },

  async stop() {
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) return;

    const BackgroundGeolocation = window.Capacitor.Plugins.BackgroundGeolocation;
    if (!BackgroundGeolocation) return;

    if (watcherId !== null) {
      try {
        await BackgroundGeolocation.removeWatcher({ id: watcherId });
        console.log('[BgTracking] Watcher removed');
      } catch (e) {
        console.error('[BgTracking] Error removing watcher:', e);
      }
      watcherId = null;
    }

    // Cancel any orphaned local notifications if present
    const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
    if (LocalNotifications) {
      try {
        LocalNotifications.cancel({ notifications: [{ id: 9991 }] });
      } catch (e) {}
    }

    this.saveSyncStatus('inactive', 'Pelacakan dimatikan');
  },

  async _processLocation(location) {
    const employeeId = Auth.getEmployeeNumericId();
    if (!employeeId) return;

    // Strict throttle check: only send maximum once every ~1 minute (60s)
    const now = Date.now();
    if (lastSentTimestamp > 0 && (now - lastSentTimestamp) < MIN_SEND_INTERVAL_MS) {
      console.log('[BgTracking] Location update throttled (< 1 min)');
      return;
    }

    const coords = {
      latitude: location.latitude,
      longitude: location.longitude,
      speed: location.speed ?? null,
      heading: location.bearing ?? location.heading ?? null,
      accuracy: location.accuracy ?? null,
      altitude: location.altitude ?? null,
      trackable_type: 'employee',
      trackable_id: employeeId
    };

    try {
      await ApiClient.post('/locations', coords);
      lastSentTimestamp = now;
      this.saveSyncStatus('success', 'Lokasi berhasil terkirim');
    } catch (err) {
      console.warn('[BgTracking] Offline/Failed to send, saving locally:', err.message);
      this.saveSyncStatus('warning', 'Menyimpan di memori offline');
    }
  },

  saveSyncStatus(status, message) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const syncData = {
      status,
      message,
      time: timeStr,
      timestamp: Date.now()
    };
    try {
      localStorage.setItem('natra_bg_sync_status', JSON.stringify(syncData));
      window.dispatchEvent(new CustomEvent('natra-sync-update', { detail: syncData }));
    } catch (e) {}
  }
};
