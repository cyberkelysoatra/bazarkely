/**
 * Service Worker custom pour BazarKELY
 * Ajoute le support de Background Sync API pour la synchronisation automatique
 * Utilise injectManifest mode avec Workbox
 * 
 * Ce fichier est utilisé comme SW principal avec Vite PWA en mode injectManifest
 */

import { precacheAndRoute, matchPrecache, cleanupOutdatedCaches, addPlugins } from 'workbox-precaching';
import { htmlForCodeGuardPlugin, isHtmlForCodeFile } from './sw/htmlGuard';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';
import { cacheNames } from 'workbox-core';

// Écouter les messages pour activer la mise à jour (contrôlée par l'utilisateur)
self.addEventListener('message', (event: any) => {
  console.log('[SW] 📨 Message reçu:', event.data);
  
  if (event.data && event.data.type === 'SKIP_WAITING') {
    console.log('[SW] ✅ Activation de la mise à jour (skipWaiting)...');
    self.skipWaiting();
  }
});

// Événement install - mise à jour 100% AUTOMATIQUE : on active la nouvelle version sans
// attendre (plus de bandeau ni de clic). Le rechargement de la page est déclenché côté
// client sur `controllerchange` (voir useServiceWorkerUpdate) pour servir le code neuf.
self.addEventListener('install', (_event: any) => {
  console.log('[SW] 📦 Installation d\'une nouvelle version — activation automatique');
  self.skipWaiting();
});

// Événement activate - purge des caches OBSOLÈTES + prise de contrôle des clients.
// On supprime tout cache d'une ANCIENNE version (pour ne jamais servir de résidus), en
// conservant le précache courant, le cache runtime courant et l'api-cache. On ne touche
// JAMAIS à IndexedDB/Dexie (données métier + file de synchronisation hors-ligne préservées).
self.addEventListener('activate', (event: any) => {
  console.log('[SW] ✅ Service Worker activé');
  event.waitUntil(
    (async () => {
      try {
        const keep = new Set<string>([cacheNames.precache, cacheNames.runtime, 'api-cache', 'bazarkely-push-receipts']);
        const names = await caches.keys();
        // NAVY ay island map kept for offline use (navy-map-<date>): replaced by the app
        // itself when map-version.json changes, never purged by an app update.
        // Light entries /plan, /pudi, /validation, /releve, /jeu own their caches (airplane mode): each of their
        // service workers removes its own old versions, the host never touches them.
        const autresModules = ['navy-map-', 'plan-', 'pudi-', 'validation-', 'releve-', 'jeu-'];
        await Promise.all(names.filter((n) => !keep.has(n) && !autresModules.some((p) => n.startsWith(p))).map((n) => caches.delete(n)));
      } catch (e) {
        console.warn('[SW] ⚠️ Purge des caches obsolètes échouée (non bloquant):', e);
      }
      await self.clients.claim();
      console.log('[SW] ✅ Contrôle des clients pris + caches obsolètes purgés');
    })()
  );
});

// Tag pour Background Sync
const SYNC_TAG = 'bazarkely-sync';

// PWA Phase 3 - Priority constants (matching types/index.ts)
const SYNC_PRIORITY = {
  CRITICAL: 0,
  HIGH: 1,
  NORMAL: 2,
  LOW: 3,
} as const;

// Nom de la base de données IndexedDB
const DB_NAME = 'BazarKELY';
const DB_VERSION = 8; // Updated to match database.ts Version 8
const SYNC_QUEUE_STORE = 'syncQueue';

/**
 * Ouvre la base de données IndexedDB depuis le Service Worker
 * Note: Le SW utilise l'API IndexedDB native, pas Dexie
 */
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      // Créer le store s'il n'existe pas
      if (!db.objectStoreNames.contains(SYNC_QUEUE_STORE)) {
        const store = db.createObjectStore(SYNC_QUEUE_STORE, { keyPath: 'id' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
  });
}

/**
 * PWA Phase 3 - Get pending operations filtered by expiration and sorted by priority
 */
async function getPendingOperations(): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onerror = () => reject(request.error);
    
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction([SYNC_QUEUE_STORE], 'readonly');
      const store = transaction.objectStore(SYNC_QUEUE_STORE);
      const getRequest = store.getAll();
      
      getRequest.onsuccess = () => {
        const allOperations = getRequest.result || [];
        const now = new Date();
        
        // PWA Phase 3: Filter operations
        const validOperations = allOperations.filter((op: any) => {
          // Filter by status and retryCount
          if (!['pending', 'failed'].includes(op.status)) return false;
          if (op.retryCount >= 3) return false;
          
          // PWA Phase 3: Filter expired operations (except CRITICAL)
          if (op.expiresAt) {
            const expiresAt = op.expiresAt instanceof Date ? op.expiresAt : new Date(op.expiresAt);
            if (expiresAt < now && op.priority !== SYNC_PRIORITY.CRITICAL) {
              console.log(`[SW] ⏰ Operation ${op.id} expired, skipping`);
              return false;
            }
          }
          
          return true;
        });
        
        // PWA Phase 3: Sort by priority (ascending) then timestamp (ascending)
        validOperations.sort((a: any, b: any) => {
          const priorityA = a.priority ?? SYNC_PRIORITY.NORMAL;
          const priorityB = b.priority ?? SYNC_PRIORITY.NORMAL;
          
          if (priorityA !== priorityB) {
            return priorityA - priorityB; // Lower priority number first
          }
          
          const timestampA = a.timestamp instanceof Date ? a.timestamp.getTime() : new Date(a.timestamp).getTime();
          const timestampB = b.timestamp instanceof Date ? b.timestamp.getTime() : new Date(b.timestamp).getTime();
          return timestampA - timestampB;
        });
        
        console.log(`[SW] 📋 Found ${validOperations.length} valid operations (sorted by priority)`);
        resolve(validOperations);
      };
      
      getRequest.onerror = () => reject(getRequest.error);
    };
    
    request.onupgradeneeded = () => {
      // Database upgrade is handled by main app, just close
      request.result.close();
      reject(new Error('Database upgrade needed'));
    };
  });
}

/**
 * Met à jour le statut d'une opération dans IndexedDB
 */
async function updateOperationStatus(
  operationId: string,
  status: 'processing' | 'pending' | 'failed',
  retryCount?: number
): Promise<void> {
  const db = await openDatabase();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([SYNC_QUEUE_STORE], 'readwrite');
    const store = transaction.objectStore(SYNC_QUEUE_STORE);
    const getRequest = store.get(operationId);
    
    getRequest.onsuccess = () => {
      const operation = getRequest.result;
      if (!operation) {
        reject(new Error(`Operation ${operationId} not found`));
        return;
      }
      
      operation.status = status;
      if (retryCount !== undefined) {
        operation.retryCount = retryCount;
      }
      
      const putRequest = store.put(operation);
      putRequest.onsuccess = () => resolve();
      putRequest.onerror = () => reject(putRequest.error);
    };
    
    getRequest.onerror = () => reject(getRequest.error);
    
    transaction.oncomplete = () => db.close();
  });
}

/**
 * PWA Phase 3 - Clean up expired operations from IndexedDB
 * CRITICAL priority operations never expire
 */
async function cleanupExpiredOperations(): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onerror = () => reject(request.error);
    
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction([SYNC_QUEUE_STORE], 'readwrite');
      const store = transaction.objectStore(SYNC_QUEUE_STORE);
      const getRequest = store.getAll();
      
      getRequest.onsuccess = () => {
        const allOperations = getRequest.result || [];
        const now = new Date();
        let cleanedCount = 0;
        
        allOperations.forEach((op: any) => {
          if (op.expiresAt) {
            const expiresAt = op.expiresAt instanceof Date ? op.expiresAt : new Date(op.expiresAt);
            // Never delete CRITICAL operations
            if (expiresAt < now && op.priority !== SYNC_PRIORITY.CRITICAL) {
              store.delete(op.id);
              cleanedCount++;
              console.log(`[SW] 🧹 Cleaned expired operation ${op.id}`);
            }
          }
        });
        
        transaction.oncomplete = () => {
          if (cleanedCount > 0) {
            console.log(`[SW] 🧹 Cleaned ${cleanedCount} expired operations`);
          }
          resolve(cleanedCount);
        };
        
        transaction.onerror = () => reject(transaction.error);
      };
      
      getRequest.onerror = () => reject(getRequest.error);
    };
    
    request.onupgradeneeded = () => {
      // Database upgrade is handled by main app, just close
      request.result.close();
      reject(new Error('Database upgrade needed'));
    };
  });
}

/**
 * Supprime une opération de la queue après succès
 */
async function deleteOperation(operationId: string): Promise<void> {
  const db = await openDatabase();
  
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([SYNC_QUEUE_STORE], 'readwrite');
    const store = transaction.objectStore(SYNC_QUEUE_STORE);
    const request = store.delete(operationId);
    
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    
    transaction.oncomplete = () => db.close();
  });
}

/**
 * Traite une opération de synchronisation
 * Envoie une requête à Supabase pour exécuter l'opération
 */
async function processOperation(operation: any): Promise<boolean> {
  try {
    const { operation: opType, table_name, data } = operation;
    
    // URL Supabase (doit correspondre à celle dans lib/supabase.ts)
    const supabaseUrl = 'https://ofzmwrzatcztoekrpvkj.supabase.co';
    
    // Construire l'URL de l'API Supabase
    let url = `${supabaseUrl}/rest/v1/${table_name}`;
    let method = 'POST';
    let body: any = null;
    
    if (opType === 'CREATE') {
      // Pour CREATE, enlever l'id car Supabase le génère
      const { id, ...insertData } = data;
      body = JSON.stringify(insertData);
      method = 'POST';
    } else if (opType === 'UPDATE') {
      const { id, ...updateData } = data;
      url = `${url}?id=eq.${id}`;
      body = JSON.stringify(updateData);
      method = 'PATCH';
    } else if (opType === 'DELETE') {
      const { id } = data;
      url = `${url}?id=eq.${id}`;
      method = 'DELETE';
    }
    
    // Récupérer le token d'authentification depuis IndexedDB
    // Le token est stocké dans IndexedDB par l'application principale
    // TODO: Implémenter le stockage du token dans IndexedDB (aucun token disponible ici)
    const authToken: string | null = null;
    
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
      'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9mem13cnphdGN6dG9la3JwdmtqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTkxNjAxMTUsImV4cCI6MjA3NDczNjExNX0.hYDpbvzwNZWmDgXPSGEgoKLR-m51TQZmaWw1whQ90Cw', // Anon key
    };
    
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    
    const response = await fetch(url, {
      method,
      headers,
      body: body || undefined,
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return true;
  } catch (error) {
    console.error(`[SW] ❌ Erreur lors du traitement de l'opération ${operation.id}:`, error);
    throw error; // Re-throw pour déclencher le retry
  }
}

/**
 * Handler pour l'événement 'sync' de Background Sync API
 * Traite toutes les opérations en attente depuis IndexedDB
 * PWA Phase 3: Supports priority-based processing and multiple sync tags
 */
self.addEventListener('sync', (event: any) => {
  console.log(`[SW] 🔄 Sync event received with tag: ${event.tag}`);
  
  // PWA Phase 3: Handle both default tag and custom tags starting with 'bazarkely-'
  if (event.tag === SYNC_TAG || event.tag.startsWith('bazarkely-')) {
    event.waitUntil(
      (async () => {
        try {
          // PWA Phase 3: Clean up expired operations first
          await cleanupExpiredOperations();
          
          // Get pending operations (already filtered and sorted by priority)
          const operations = await getPendingOperations();
          
          if (operations.length === 0) {
            console.log('[SW] ✅ No pending operations to sync');
            return;
          }
          
          console.log(`[SW] 📤 Processing ${operations.length} operations (sorted by priority)`);
          
          let successCount = 0;
          let errorCount = 0;
          
          // Process operations sequentially (already sorted by priority)
          for (const operation of operations) {
            const priorityLabel = ['CRITICAL', 'HIGH', 'NORMAL', 'LOW'][operation.priority ?? 2];
            console.log(`[SW] 🔄 Processing ${operation.operation} on ${operation.table_name} (priority: ${priorityLabel})`);
            
            try {
              // Marquer comme "processing"
              await updateOperationStatus(operation.id, 'processing');
              
              // Traiter l'opération
              const success = await processOperation(operation);
              
              if (success) {
                // Supprimer de la queue
                await deleteOperation(operation.id);
                successCount++;
                console.log(`[SW] ✅ Opération ${operation.id} synchronisée avec succès`);
              } else {
                throw new Error('Operation failed');
              }
            } catch (error) {
              errorCount++;
              const newRetryCount = (operation.retryCount || 0) + 1;
              
              if (newRetryCount >= 3) {
                // Maximum de tentatives atteint
                await updateOperationStatus(operation.id, 'failed', newRetryCount);
                console.error(`[SW] ❌ Opération ${operation.id} a échoué après 3 tentatives`);
              } else {
                // Réessayer plus tard
                await updateOperationStatus(operation.id, 'pending', newRetryCount);
                console.log(`[SW] ⏳ Opération ${operation.id} sera réessayée (tentative ${newRetryCount}/3)`);
                // Re-throw pour déclencher un nouveau sync event
                throw error;
              }
            }
          }
          
          console.log(`[SW] ✅ Traitement terminé: ${successCount} succès, ${errorCount} erreurs`);
        } catch (error) {
          console.error('[SW] ❌ Sync failed:', error);
          throw error; // Re-throw to trigger retry
        }
      })()
    );
  }
});

// ---------------------------------------------------------------------------------
// Notifications (Web Push phase 1) — moved here from the orphan public/sw-notifications.js,
// which nothing ever registered (a scope has ONE service worker: this one).
// ---------------------------------------------------------------------------------

/** Relative in-app link only; anything else falls back to the given default. */
function safeInAppUrl(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^\/(?!\/)/.test(value) ? value : fallback;
}

// Diagnostic receipt log: the last 10 push titles + reception time, readable by the page
// (caches.open(PUSH_RECEIPTS_CACHE)). Titles only — bodies never carry sensitive data but
// are not kept anyway. Proves reception where the OS notification center cannot be read.
const PUSH_RECEIPTS_CACHE = 'bazarkely-push-receipts';
const PUSH_RECEIPTS_KEY = '/__push-receipts';

async function recordPushReceipt(title: string): Promise<void> {
  try {
    const cache = await caches.open(PUSH_RECEIPTS_CACHE);
    const previous = await cache.match(PUSH_RECEIPTS_KEY);
    const list: Array<{ title: string; receivedAt: string }> = previous ? await previous.json() : [];
    list.unshift({ title, receivedAt: new Date().toISOString() });
    await cache.put(
      PUSH_RECEIPTS_KEY,
      new Response(JSON.stringify(list.slice(0, 10)), { headers: { 'Content-Type': 'application/json' } })
    );
  } catch (e) {
    console.warn('[SW] ⚠️ Push receipt not recorded (non bloquant):', e);
  }
}

// Remote push. Must survive a missing or malformed payload: show a default message.
self.addEventListener('push', (event: any) => {
  let payload: any = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    try {
      payload = { body: event.data?.text() };
    } catch {
      payload = {};
    }
  }
  if (!payload || typeof payload !== 'object') payload = {};

  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title : 'BazarKELY';
  const body = typeof payload.body === 'string' && payload.body.trim()
    ? payload.body
    : 'Vous avez une nouvelle notification.';
  const url = safeInAppUrl(payload.url ?? payload.data?.clickAction, '/');

  event.waitUntil(
    Promise.all([
      recordPushReceipt(title),
      self.registration.showNotification(title, {
      body,
      icon: '/icon-192x192.png',
      badge: '/icon-192x192.png',
      tag: typeof payload.tag === 'string' ? payload.tag : undefined,
      data: { clickAction: url, notificationId: payload.notificationId },
      actions: [
        { action: 'view', title: 'Voir' },
        { action: 'dismiss', title: 'Ignorer' }
      ]
      } as NotificationOptions).catch((e: unknown) => console.error('[SW] ❌ showNotification failed:', e))
    ])
  );
});

self.addEventListener('notificationclick', (event: any) => {
  event.notification.close();
  const action: string = event.action;
  const data = event.notification.data || {};

  if (action === 'dismiss') {
    event.waitUntil(
      self.clients.matchAll().then((clients: any[]) => {
        clients.forEach((client: any) =>
          client.postMessage({ type: 'NOTIFICATION_DISMISSED', notificationId: data.notificationId })
        );
      })
    );
    return;
  }

  const clickAction = safeInAppUrl(data.clickAction, '/dashboard');
  event.waitUntil(
    (async () => {
      const windows: any[] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        client.postMessage({
          type: 'NOTIFICATION_CLICK',
          notificationId: data.notificationId,
          action: action || 'view',
          clickAction
        });
      }
      const existing = windows.find((c: any) => c.url.startsWith(self.location.origin));
      if (existing) {
        await existing.focus();
        try {
          await existing.navigate(clickAction);
        } catch {
          // Uncontrolled window: navigate() rejects — focusing it is enough.
        }
        return;
      }
      await self.clients.openWindow(clickAction);
    })()
  );
});

self.addEventListener('notificationclose', (event: any) => {
  const notificationId = event.notification.data?.notificationId;
  event.waitUntil(
    self.clients.matchAll().then((clients: any[]) => {
      clients.forEach((client: any) => client.postMessage({ type: 'NOTIFICATION_CLOSED', notificationId }));
    })
  );
});

// Précharger et router les assets
// Typed loosely: the app tsconfig uses the DOM lib, whose ServiceWorkerGlobalScope lacks
// addEventListener / clients / registration (the WebWorker lib cannot be mixed with DOM).
declare const self: any & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// Never store an HTML page in place of a code file (MICRO-CC-01): the guard also refuses
// status >= 400 (it replaces Workbox's default precache cacheability plugin). A refused file
// fails this install: the current service worker stays and the next load retries.
addPlugins([htmlForCodeGuardPlugin]);

// Précharger les assets définis par Vite PWA
precacheAndRoute(self.__WB_MANIFEST);

// Supprime les précaches Workbox PÉRIMÉS (entrées d'anciennes versions) à l'activation.
// Complète la purge manuelle de l'événement `activate` ci-dessus.
cleanupOutdatedCaches();

// Navigation SPA : « réseau d'abord » avec repli offline sur le précache.
// EN LIGNE → on récupère l'index.html FRAIS depuis le réseau (qui, grâce au no-cache de
// la racine dans public/_headers, contourne un éventuel index.html périmé en cache edge
// Cloudflare) → l'utilisateur a toujours le dernier bundle index-<hash>.js sans purge.
// HORS-LIGNE / réseau en échec ou trop lent (timeout 3 s) → repli sur l'index.html
// PRÉCACHÉ (matchPrecache) → l'app charge toujours offline (le « Scan ticket » Tesseract,
// précaché séparément, reste utilisable). Remplace l'ancien handler « cache d'abord »
// (createHandlerBoundToURL) qui servait l'index.html précaché avant le réseau, donc périmé
// tant que le nouveau SW n'avait pas activé son précache.
const navigationHandler = new NetworkFirst({
  cacheName: 'html-cache',
  networkTimeoutSeconds: 3,
  plugins: [
    {
      // Réseau ET cache runtime indisponibles (1ʳᵉ visite offline) → index.html précaché.
      handlerDidError: async () =>
        (await matchPrecache('/index.html')) || Response.error(),
    },
  ],
});
const navigationRoute = new NavigationRoute(navigationHandler, {
  denylist: [
    /^\/api\/.*/i,
    /^\/supabase\/.*/i,
    /\.(?:js|css|png|svg|ico|woff2?|ttf|eot|jpg|jpeg|gif|webp|json|xml|txt|pdf|zip)$/i,
    /^\/sw\.js$/i,
    /^\/workbox-.*\.js$/i,
    /^\/manifest\.json$/i,
    /^\/manifest\.webmanifest$/i,
    // PUDi (v3.93.0) : page légère séparée, jamais servie par la coquille de l'hôte.
    /^\/pudi(\/|$|\?)/,
    // Validation client (VALIDCLIENT-CC-02) : idem, page légère /validation avec son propre SW.
    /^\/validation(\/|$|\?)/,
    // Mon business plan (NEC-CC-01) : idem, page légère /plan avec son propre SW.
    /^\/plan(\/|$|\?)/,
    // Relevé terrain (RELEVE-CC-03) : idem, page légère /releve avec son propre SW.
    /^\/releve(\/|$|\?)/,
    // NAVY ay, la course (NAVY-CC-05) : idem, page du jeu /jeu avec son propre SW.
    /^\/jeu(\/|$|\?)/,
    // Supplier sheets (FICHE-CC-01): served by functions/f from KV, never by the host shell.
    /^\/f(\/|$|\?)/
  ]
});
registerRoute(navigationRoute);

// Cache runtime pour les API
registerRoute(
  /^https:\/\/api\.bazarkely\.agirpourlequite\.org/,
  new NetworkFirst({
    cacheName: 'api-cache',
    plugins: [
      {
        cacheKeyWillBeUsed: async ({ request }) => request.url,
        cacheWillUpdate: async ({ request, response }) => {
          return response && response.status === 200 && !isHtmlForCodeFile(request, response) ? response : null;
        }
      }
    ]
  })
);

