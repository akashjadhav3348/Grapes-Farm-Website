import { useState } from 'react';
import { confirmDashboardAction } from './dashboardToast.js';
import { RichTextEditor } from './RichText.jsx';

export function FarmRegister({ content, change }) {
  const [draft, setDraft] = useState(() => new URLSearchParams(location.search).get('action') === 'add'
    ? {id:crypto.randomUUID(),name:'',village:'',description:'',visible:true} : null);
  const farms = content.additionalFarms ?? [];
  const [error,setError] = useState('');
  function save(event) {
    event.preventDefault();
    if (!draft.name.trim() || !draft.village.trim()) {
      setError('Farm name and village are required.');
      return;
    }
    const record = { ...draft, name: draft.name.trim(), village: draft.village.trim() };
    change(farms.some(f => f.id === record.id) ? farms.map(f => f.id === record.id ? record : f) : [...farms, record]);
    setDraft(null);
    setError('');
  }
  return <section className="admin-panel farm-register"><h3>Additional farms</h3>
    {farms.map(f => <p key={f.id}><strong>{f.name}</strong> · {f.village} <button type="button" className="admin-btn" onClick={() => setDraft({...f})}>Edit</button> <button type="button" className="admin-btn" onClick={async () => { if (await confirmDashboardAction('Remove this farm from the draft?')) change(farms.filter(x => x.id !== f.id)); }}>Remove</button></p>)}
    {!draft ? <button type="button" className="admin-btn blue" onClick={() => setDraft({ id:crypto.randomUUID(), name:'', village:'', description:'', visible:true })}>Add farm</button> : <form className="dashboard-entry-form" onSubmit={save}>
      {['name','village'].map(key => <label key={key}>{key === 'name' ? 'Farm name *' : 'Village *'}<input required maxLength={120} value={draft[key]} onChange={e => { setDraft({...draft,[key]:e.target.value}); setError(''); }}/></label>)}
      <RichTextEditor label="Description" value={draft.description} onChange={(description) => setDraft({ ...draft, description })} />
      <label><input type="checkbox" checked={draft.visible} onChange={e=>setDraft({...draft,visible:e.target.checked})}/> Show on website</label>
      {error && <p role="alert">{error}</p>}
      <div className="dashboard-form-footer">
        <button type="button" className="admin-btn" onClick={()=>{setDraft(null);setError('');}}>Cancel</button>
        <button type="submit" className="admin-btn blue">Apply to draft</button>
      </div>
    </form>}
  </section>;
}
