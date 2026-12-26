package com.speedbikeplus

import android.service.notification.NotificationListenerService

/**
 * Necessário para o binding do MediaSessionManager.getActiveSessions().
 * A leitura e o controle da mídia são feitos por CockpitModule.
 */
class CockpitMediaListenerService : NotificationListenerService()
