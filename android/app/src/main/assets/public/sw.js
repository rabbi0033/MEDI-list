/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "ea6347d254c0c94f11f61545f670698a"
  }, {
    "url": "pwa-512x512.png",
    "revision": "483978901b97a9474c2cccb424f056e6"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b454c7a6a862da2a6054adb5bde5ec33"
  }, {
    "url": "index.html",
    "revision": "36adde8b5ecebc0681f5821247a00bc8"
  }, {
    "url": "icon.svg",
    "revision": "22c9c4191047b862771360e354d719ae"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "57cae92fc8e62e5424fc30e56e22e0bc"
  }, {
    "url": "assets/web-DPlQjK48.js",
    "revision": null
  }, {
    "url": "assets/web-C9zXNfBV.js",
    "revision": null
  }, {
    "url": "assets/index-DYik57HT.js",
    "revision": null
  }, {
    "url": "assets/index-BD6g18Ae.css",
    "revision": null
  }, {
    "url": "assets/aistudio/image_87c79921.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "57cae92fc8e62e5424fc30e56e22e0bc"
  }, {
    "url": "icon.svg",
    "revision": "22c9c4191047b862771360e354d719ae"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b454c7a6a862da2a6054adb5bde5ec33"
  }, {
    "url": "pwa-512x512.png",
    "revision": "483978901b97a9474c2cccb424f056e6"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "ea6347d254c0c94f11f61545f670698a"
  }, {
    "url": "manifest.webmanifest",
    "revision": "56174e8b11e61160b4ddc9b5fdabaee9"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
