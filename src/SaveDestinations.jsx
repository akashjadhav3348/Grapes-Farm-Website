import { useRef, useState } from 'react';
import { browserSaveFolder, readPublishedContent } from './content.js';
import { publishingTarget } from './githubPublish.js';

export default function SaveDestinations({ connected, connectGitHub, folder, setFolder, onLoadLive, busy, buttonClass }) {
  const dialog = useRef(null);
  const tokenInput = useRef(null);
  const [status, setStatus] = useState('');
  const [working, setWorking] = useState(false);
  const folderSupported = typeof window.showDirectoryPicker === 'function';

  async function chooseFolder() {
    setWorking(true);
    try {
      const selected = await window.showDirectoryPicker({ mode: 'readwrite', id: 'aishwary-content' });
      const publicFolder = selected.name === 'public' ? selected : await selected.getDirectoryHandle('public');
      const selection = { publicFolder, projectRoot: selected.name === 'public' ? null : selected };
      await browserSaveFolder(selection);
      setFolder(selection);
      setStatus('Project folder connected.');
    } catch (error) {
      if (error.name !== 'AbortError') setStatus('Choose the project root or its public folder and allow write access.');
    } finally {
      setWorking(false);
    }
  }

  async function disconnectFolder() {
    try {
      await browserSaveFolder(null);
      setFolder(null);
      setStatus('Project folder disconnected.');
    } catch {
      setStatus('Unable to disconnect folder. Try again.');
    }
  }

  async function loadLive() {
    setWorking(true);
    try {
      const next = await readPublishedContent();
      if (!next) throw new Error('The website does not have a published content.json yet.');
      onLoadLive(next);
      setStatus('Live content loaded into the editor.');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setWorking(false);
    }
  }

  return <>
    <button className={buttonClass} type="button" disabled={busy} onClick={() => {
      setStatus('');
      dialog.current.showModal();
    }}><i className="bi bi-sliders" aria-hidden="true" /> Save destinations</button>
    <dialog className="admin-dialog save-destinations-dialog" ref={dialog} aria-labelledby="save-destinations-heading"
      onClose={() => { if (tokenInput.current) tokenInput.current.value = ''; }}>
      <h2 id="save-destinations-heading">Save destinations</h2>
      <section>
        <h3><i className="bi bi-github" aria-hidden="true" /> GitHub</h3>
        <p>{publishingTarget.repository} · {publishingTarget.branch}</p>
        <p>Connect with a fine-grained Contents read/write token for this dashboard session.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          const value = tokenInput.current.value.trim();
          tokenInput.current.value = '';
          if (!value) return;
          connectGitHub(value);
          setStatus('GitHub will be updated on the next save.');
        }}>
          <label>GitHub access token<input ref={tokenInput} type="password" required autoComplete="off" spellCheck={false} /></label>
          <div className="dashboard-save-group">
            <button className="admin-btn blue" type="submit">{connected ? 'Replace token' : 'Connect GitHub'}</button>
            {connected && <button className="admin-btn" type="button" onClick={() => {
              connectGitHub('');
              setStatus('GitHub disconnected.');
            }}>Disconnect GitHub</button>}
          </div>
        </form>
      </section>
      <section>
        <h3><i className="bi bi-folder2-open" aria-hidden="true" /> Project folder</h3>
        <p>{folder ? 'Connected to ' + (folder.projectRoot?.name ?? folder.publicFolder?.name ?? folder.name) + ' folder.' : 'Choose the project root to sync public files and remove stale build copies.'}</p>
        {folderSupported ? <div className="dashboard-save-group">
          <button className="admin-btn" type="button" disabled={working} onClick={chooseFolder}>{folder ? 'Change folder' : 'Choose folder'}</button>
          {folder && <button className="admin-btn" type="button" disabled={working} onClick={disconnectFolder}>Disconnect folder</button>}
        </div> : <p>This browser does not support writing to a project folder.</p>}
      </section>
      {status && <p role="status">{status}</p>}
      <div className="dashboard-save-group">
        <button className="admin-btn" type="button" disabled={working} onClick={loadLive}>Load live content</button>
        <button className="admin-btn" type="button" disabled={working} onClick={() => dialog.current.close()}>Done</button>
      </div>
    </dialog>
  </>;
}
