import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './rich-text.css';

const marker = '<!--aishwary-rich-text-v1-->';
const tags = new Set(['p', 'div', 'br', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'span']);
const discarded = new Set(['script', 'style', 'template', 'iframe', 'object', 'svg', 'math']);
const alignments = new Set(['left', 'center', 'right', 'justify']);

function safeHTML(html) {
  const source = document.createElement('template');
  const output = document.createElement('template');
  source.innerHTML = html;
  function copy(node, parent, depth = 0) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(document.createTextNode(node.data));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || depth > 60 || discarded.has(node.localName)) return;
    const tag = node.localName;
    const element = tags.has(tag) ? document.createElement(tag === 'b' ? 'strong' : tag === 'i' ? 'em' : tag) : null;
    if (element) {
      const alignment = node.style?.textAlign || node.getAttribute('align')?.toLowerCase();
      if (alignments.has(alignment)) element.style.textAlign = alignment;
      if (/^(bold|[6-9]00)$/.test(node.style?.fontWeight ?? '')) element.style.fontWeight = 'bold';
      if (node.style?.fontStyle === 'italic') element.style.fontStyle = 'italic';
      parent.append(element);
    }
    for (const child of node.childNodes) copy(child, element ?? parent, depth + 1);
  }
  for (const child of source.content.childNodes) copy(child, output.content);
  return output.innerHTML;
}

function displayHTML(value) {
  if (value.startsWith(marker)) return safeHTML(value.slice(marker.length));
  const paragraph = document.createElement('p');
  paragraph.textContent = value;
  return paragraph.outerHTML;
}

export function descriptionText(value = '') {
  if (!value.startsWith(marker)) return value;
  const container = document.createElement('template');
  container.innerHTML = safeHTML(value.slice(marker.length));
  for (const element of container.content.querySelectorAll('p, div, br, li')) element.after(document.createTextNode(' '));
  return container.content.textContent.replace(/\s+/g, ' ').trim();
}

export function RichDescription({ value = '', className = '' }) {
  return <div className={`rich-description ${className}`} dangerouslySetInnerHTML={{ __html: displayHTML(value) }} />;
}

const toolGroups = [
  { label: 'Text style', tone: 'plum', tools: [
    ['bold', 'Bold', 'type-bold'],
    ['italic', 'Italic', 'type-italic'],
  ] },
  { label: 'Lists', tone: 'leaf', tools: [
    ['insertUnorderedList', 'Bullet list', 'list-ul'],
    ['insertOrderedList', 'Numbered list', 'list-ol'],
  ] },
  { label: 'Alignment', tone: 'sky', tools: [
    ['justifyLeft', 'Align left', 'text-left'],
    ['justifyCenter', 'Center', 'text-center'],
    ['justifyRight', 'Align right', 'text-right'],
    ['justifyFull', 'Justify', 'justify'],
  ] },
  { label: 'Edit history', tone: 'sand', tools: [
    ['undo', 'Undo', 'arrow-counterclockwise'],
    ['redo', 'Redo', 'arrow-clockwise'],
  ] },
];
const toggleTools = toolGroups.slice(0, 3).flatMap(({ tools }) => tools.map(([command]) => command));

export function RichTextEditor({ label, value, onChange, className = '', required = false, disabled = false }) {
  const id = useId();
  const editor = useRef(null);
  const savedRange = useRef(null);
  const lastValue = useRef();
  const [pressed, setPressed] = useState('');
  const counts = useMemo(() => {
    const text = descriptionText(value).trim();
    return { words: text ? text.split(/\s+/u).length : 0, characters: Array.from(text).length };
  }, [value]);

  useLayoutEffect(() => {
    if (lastValue.current === value) return;
    lastValue.current = value;
    editor.current.innerHTML = value ? displayHTML(value) : '';
    savedRange.current = null;
  }, [value]);

  function rememberSelection() {
    const selection = window.getSelection();
    if (selection.rangeCount && editor.current.contains(selection.anchorNode) && editor.current.contains(selection.focusNode)) {
      savedRange.current = selection.getRangeAt(0).cloneRange();
      setPressed(toggleTools.filter((command) => document.queryCommandState(command)).join(' '));
    }
  }

  function commit() {
    if (!editor.current) return;
    const next = editor.current.textContent.trim() ? marker + safeHTML(editor.current.innerHTML) : '';
    if (next === lastValue.current) return;
    lastValue.current = next;
    onChange(next);
  }

  function format(command) {
    editor.current.focus();
    const selection = window.getSelection();
    const range = savedRange.current;
    if (range && editor.current.contains(range.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    document.execCommand(command);
    rememberSelection();
    commit();
  }

  return <div className={`rich-text-field ${className}`}>
    <div className="rich-text-heading">
      <span className="rich-text-heading-icon"><i className="bi bi-file-earmark-richtext" aria-hidden="true" /></span>
      <span id={id} className="rich-text-label">{label}{required && <span className="rich-text-required" aria-hidden="true"> *</span>}</span>
    </div>
    <div className="rich-text-toolbar" role="group" aria-label={`${label} formatting`}>
      {toolGroups.map(({ label: groupLabel, tone, tools }) => <div key={tone} className="rich-text-tool-group" data-tone={tone} role="group" aria-label={groupLabel}>
        {tools.map(([command, title, icon]) => <button key={command} type="button" title={title} aria-label={title}
          aria-pressed={toggleTools.includes(command) ? pressed.split(' ').includes(command) : undefined}
          disabled={disabled} onMouseDown={(event) => { event.preventDefault(); rememberSelection(); }} onClick={() => format(command)}>
          <i className={`bi bi-${icon}`} aria-hidden="true" />
        </button>)}
      </div>)}
    </div>
    <div className="rich-text-canvas">
      <div ref={editor} className="rich-text-input rich-description" role="textbox" aria-multiline="true"
        aria-labelledby={id} aria-required={required} aria-disabled={disabled} data-rich-required={required || undefined}
        contentEditable={!disabled} onBlur={rememberSelection} onMouseUp={rememberSelection}
        onKeyUp={rememberSelection} onInput={() => { rememberSelection(); commit(); }}
        onDrop={(event) => event.preventDefault()}
        onPaste={(event) => {
          event.preventDefault();
          document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
          commit();
        }} />
    </div>
    <div className="rich-text-status">
      <span><i className="bi bi-text-paragraph" aria-hidden="true" /> <strong>{counts.words}</strong> words</span>
      <span><strong>{counts.characters}</strong> characters</span>
    </div>
  </div>;
}
