import './editor-pages.css';

export default function EditorIntro({ title, icon, tone = 'green', children, actions }) {
  return <header className="editor-intro" data-tone={tone}>
    <span className="editor-intro-icon" aria-hidden="true"><i className={`bi bi-${icon}`}/></span>
    <div className="editor-intro-copy"><h2>{title}</h2>{children && <p>{children}</p>}</div>
    {actions && <div className="editor-intro-actions">{actions}</div>}
  </header>;
}
