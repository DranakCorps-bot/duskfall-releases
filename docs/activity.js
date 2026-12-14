// The HTML keeps a dated snapshot if a request fails, times out or is rate limited.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const format = n => n.toLocaleString('en-US');
  const releases = 'https://api.github.com/repos/DranakCorps-bot/duskfall-releases/releases';
  const service = 'https://duskfall-telemetry.eqbuddy-telemetry.workers.dev';

  async function read(url, signal) {
    const response = await fetch(url, {
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal
    });
    if (!response.ok) throw Error('Data unavailable');
    return response.json();
  }

  function showDownloads(zip, game, date) {
    byId('zip-count').textContent = format(zip);
    byId('package-count').textContent = format(game);
    byId('download-date').textContent = 'GitHub downloads · ' +
      date.toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'});
  }

  async function downloads(signal) {
    // Share one recent snapshot across visitors. If stale, try public metadata
    // directly. No GitHub credentials or visitor identifiers are needed.
    try {
      const {zip, game, updated} = await read(service + '/downloads', signal);
      if ([zip, game, updated].every(n => Number.isSafeInteger(n) && n >= 0) &&
          updated > 0 && updated * 1000 <= Date.now() + 300000) {
        showDownloads(zip, game, new Date(updated * 1000));
        if (Date.now() - updated * 1000 < 3600000) return;
      }
    } catch { /* Try the release metadata. */ }

    const counts = new Map([['Duskfall-Windows.zip', 0], ['Duskfall.game', 0]]);
    const seen = new Set();
    const found = new Set();
    for (let page = 1; page <= 20; page++) {
      const rows = await read(releases + '?per_page=100&page=' + page, signal);
      if (!Array.isArray(rows) || rows.length > 100) return;
      for (const row of rows) {
        if (row.draft || row.prerelease) continue;
        if (row.draft !== false || row.prerelease !== false || !Array.isArray(row.assets)) return;
        for (const asset of row.assets) {
          const {id, name, download_count: n} = asset;
          if (!counts.has(name) || seen.has(id)) continue;
          if (!Number.isSafeInteger(id) || !Number.isSafeInteger(n) || n < 0) return;
          seen.add(id);
          found.add(name);
          counts.set(name, counts.get(name) + n);
        }
      }
      if (rows.length === 100) continue;
      if (found.size !== counts.size) return;
      showDownloads(counts.get('Duskfall-Windows.zip'), counts.get('Duskfall.game'), new Date());
      return;
    }
  }

  async function hours(signal) {
    const data = await read(service + '/stats', signal);
    if (!Number.isSafeInteger(data.hours) || data.hours < 0) return;
    byId('play-hours').textContent = data.hours === 0 ? 'Under 1' : format(data.hours);
    byId('hours-note').textContent =
      'Estimated hours include visible, active runs on reporting Windows installations. Menus and pauses are excluded.';
  }

  async function refresh(load) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try { await load(controller.signal); }
    catch { /* Keep each fallback independent. */ }
    finally { clearTimeout(timeout); }
  }
  refresh(downloads);
  refresh(hours);
})();
