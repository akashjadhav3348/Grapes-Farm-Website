import { useState } from 'react';

export default function CropCreate({ onCreate }) {
  const [name, setName] = useState('');
  const [english, setEnglish] = useState('');
  const [error, setError] = useState('');
  function add(event) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a crop name.');
      return;
    }
    onCreate({
      id: crypto.randomUUID(), name: name.trim(), english: english.trim(),
      description: '', alt: name.trim(), photo: '', visible: true,
    });
    setName('');
    setEnglish('');
    setError('');
  }
  return <form className="admin-panel dashboard-entry-form" id="create-crop" onSubmit={add}>
    <h3>Add crop</h3>
    <div className="row g-3">
      <label className="col-md-6">Crop name *<input required value={name} maxLength={120} aria-invalid={Boolean(error)} aria-describedby={error ? 'crop-form-error' : undefined} onInvalid={() => setError('Enter a crop name.')} onChange={event => { setName(event.target.value); setError(''); }} /></label>
      <label className="col-md-6">English name<input value={english} maxLength={120} onChange={event => setEnglish(event.target.value)} /></label>
    </div>
    {error && <p id="crop-form-error" role="alert">{error}</p>}
    <div className="dashboard-form-footer"><button type="submit" className="admin-btn blue"><i className="bi bi-plus-circle" aria-hidden="true" />Add crop to draft</button></div>
  </form>;
}
