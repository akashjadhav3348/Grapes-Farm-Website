import { useEffect, useState } from 'react';
import './overview-clock.css';

const zone = 'Asia/Kolkata';
const timeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const shortDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: zone, weekday: 'short', day: 'numeric', month: 'short',
});
const fullDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: zone, dateStyle: 'full',
});

export default function OverviewClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  const parts = Object.fromEntries(timeFormat.formatToParts(now).map(({ type, value }) => [type, value]));
  const hours = Number(parts.hour);
  const minutes = Number(parts.minute);
  const seconds = Number(parts.second);
  const digital = [String(hours % 12 || 12).padStart(2, '0'), parts.minute, parts.second].join(':');
  const period = hours < 12 ? 'AM' : 'PM';

  return <div className="overview-clock" tabIndex={0} aria-label="India clock" aria-describedby="overview-clock-details">
    <div className="overview-clock-dial" aria-hidden="true">
      <span className="overview-clock-ticks" />
      {[12, 3, 6, 9].map((mark) => <span className={`overview-clock-number clock-mark-${mark}`} key={mark}>{mark}</span>)}
      <span className="overview-clock-hand hour" style={{ rotate: `${hours * 30 + minutes / 2}deg` }} />
      <span className="overview-clock-hand minute" style={{ rotate: `${minutes * 6 + seconds / 10}deg` }} />
      <span className="overview-clock-hand second" style={{ rotate: `${seconds * 6}deg` }} />
      <span className="overview-clock-pin" />
    </div>
    <div className="overview-clock-readout">
      <span className="overview-clock-zone">India <abbr title="Indian Standard Time">IST</abbr></span>
      <time className="overview-clock-time" dateTime={now.toISOString()}>{digital} <small>{period}</small></time>
      <span className="overview-clock-date">{shortDate.format(now)}</span>
      <span className="overview-clock-progress" aria-hidden="true"><span style={{ width: `${(seconds + 1) / 60 * 100}%` }} /></span>
    </div>
    <div className="overview-clock-details" id="overview-clock-details" role="tooltip">
      <strong>{fullDate.format(now)}</strong>
      <span>{digital} {period} IST · UTC+05:30</span>
    </div>
  </div>;
}
