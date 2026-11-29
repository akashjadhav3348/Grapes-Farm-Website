import { useState } from 'react';
import './tasks.css';

export function taskDayKey(date) {
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}

export function formatTaskDay(day) {
  return new Date(`${day}T12:00:00`).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
}

export default function TaskCalendar({ counts, selected, onSelect }) {
  const [month,setMonth] = useState(() => new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const today = taskDayKey(new Date());
  const days = new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  function move(step) {
    setMonth(current=>new Date(current.getFullYear(),current.getMonth()+step,1));
  }
  return <section className="task-card task-calendar" aria-labelledby="task-calendar-title">
    <header className="task-card-heading"><i className="bi bi-calendar3 task-mark" aria-hidden="true" /><h3 id="task-calendar-title">Calendar</h3>
      <button type="button" className="admin-btn" onClick={()=>{
        const now = new Date();
        setMonth(new Date(now.getFullYear(),now.getMonth(),1));
        onSelect(today);
      }}>Today</button>
    </header>
    <div className="task-month">
      <button type="button" className="admin-btn" aria-label="Previous task month" onClick={()=>move(-1)}><i className="bi bi-chevron-left" aria-hidden="true" /></button>
      <strong aria-live="polite">{month.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</strong>
      <button type="button" className="admin-btn" aria-label="Next task month" onClick={()=>move(1)}><i className="bi bi-chevron-right" aria-hidden="true" /></button>
    </div>
    <div className="task-days">
      {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><span key={day}>{day}</span>)}
      {Array.from({length:month.getDay()},(_,i)=><span key={`blank-${i}`} />)}
      {Array.from({length:days},(_,i)=>{
        const day=taskDayKey(new Date(month.getFullYear(),month.getMonth(),i+1));
        const count=counts.get(day) || 0;
        return <button type="button" key={day} aria-current={day===today?'date':undefined} aria-pressed={day===selected}
          aria-label={`${formatTaskDay(day)}, ${count} ${count===1?'task':'tasks'}`} onClick={()=>onSelect(day===selected?'':day)}>
          {i+1}{count>0 && <span className="task-day-dot" aria-hidden="true" />}
        </button>;
      })}
    </div>
    <div className="task-calendar-footer">
      {selected ? <p aria-live="polite">Showing {formatTaskDay(selected)}</p> : <p><span className="task-date-key" aria-hidden="true" />Scheduled tasks</p>}
      {selected && <button type="button" className="admin-btn" onClick={()=>onSelect('')}>Show all dates</button>}
    </div>
  </section>;
}
