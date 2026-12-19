import {
  ApplicationConfig,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {provideRouter, withDisabledInitialNavigation} from '@angular/router';
import {provideServiceWorker} from '@angular/service-worker';

import {routes} from './app.routes';
import {IS_STANDALONE_HTML} from './standalone-html';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    IS_STANDALONE_HTML ? provideRouter(routes, withDisabledInitialNavigation()) : provideRouter(routes),
    provideServiceWorker('sw.js', { enabled: !isDevMode() && !IS_STANDALONE_HTML, registrationStrategy: 'registerImmediately' }),
  ],
};
