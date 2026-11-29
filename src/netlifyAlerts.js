import { useEffect, useState } from 'react';
import { playNotificationSound } from './dashboardSound.js';

let cachedRequest;
let requestedAt = 0;

export function readNetlifyActivity() {
  const now = Date.now();
  if (!cachedRequest || now - requestedAt >= 2000) {
    requestedAt = now;
    cachedRequest = fetch('/api/admin/activity', {
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    }).then(async (response) => ({ ok: response.ok, result: await response.json().catch(() => null) }));
  }
  return cachedRequest;
}

function latestProductionState(deploys) {
  const latest = deploys.find((item) => !item.context || item.context === 'production');
  if (!latest?.id) return null;
  if (['error', 'failed'].includes(latest.state)) return { id: latest.id, state: 'failed', title: 'Netlify deployment failed' };
  if (latest.state === 'ready') return { id: latest.id, state: 'ready', title: 'Netlify production deploy is live' };
  if (['new', 'pending', 'preparing', 'enqueued', 'building', 'uploading', 'running'].includes(latest.state)) {
    return { id: latest.id, state: 'building', title: 'Netlify production deploy is in progress' };
  }
  return null;
}

export function useNetlifyAlerts(enabled) {
  const [alert, setAlert] = useState(null);
  const [deployment, setDeployment] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    let previous;
    let active = true;
    let running = false;
    async function check() {
      if (document.hidden || running) return;
      running = true;
      try {
        const { ok, result } = await readNetlifyActivity();
        if (!active) return;
        setDeployment(ok && result ? result : { unavailable: true });
        if (!ok || !Array.isArray(result?.deploys)) return;
        const next = latestProductionState(result.deploys);
        if (next && previous !== undefined && (next.id !== previous?.id || next.state !== previous?.state)) {
          setAlert(next);
          playNotificationSound('netlify');
          window.dispatchEvent(new CustomEvent('dashboard-notification', { detail: { kind: 'netlify', title: next.title } }));
        }
        previous = next;
      } catch {
        // The Netlify Activity page displays connection and setup errors.
      } finally {
        running = false;
      }
    }
    void check();
    const timer = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [enabled]);

  return [alert, () => setAlert(null), deployment];
}

export function deploymentSaveStatus(commit, deployment) {
  if (!commit) return 'Waiting for a GitHub commit';
  if (deployment?.liveCommit === commit) return 'Live production deploy confirmed';
  if (deployment?.unavailable) return 'Deploy status unavailable. Check Netlify Activity.';
  const match = deployment?.deploys?.find((entry) => entry.context === 'production' && entry.commit_ref === commit);
  if (['error', 'failed'].includes(match?.state)) return 'Production deploy failed. Check Netlify Activity.';
  return 'Waiting for Netlify to publish this commit';
}
