import { useState } from 'react';
import { family } from './data.js';
import './member-avatar.css';

const knownAvatars = new Map();
const nameKey = (name) => name.normalize('NFC').trim().replace(/\s+/g, ' ');
function remember(person) {
  knownAvatars.set(nameKey(person.name), person.avatar || 'man');
  if (typeof person.spouse === 'string') knownAvatars.set(nameKey(person.spouse), person.avatar === 'woman' ? 'man' : 'woman');
  person.children?.forEach(remember);
}
remember(family.owner);
remember(family.spouse);
family.branches.forEach(remember);

export function MemberAvatar({ member }) {
  const avatar = knownAvatars.get(nameKey(member.name)) ?? ({ female: 'woman', male: 'man' })[member.gender];
  const portrait = avatar && `${import.meta.env.BASE_URL}assets/family/${avatar}.jpg`;
  return <AvatarImage key={member.id} photo={member.photo} portrait={portrait} />;
}

function AvatarImage({ photo, portrait }) {
  const [failed, setFailed] = useState([]);
  const source = [photo, portrait].find((url) => url && !failed.includes(url));

  return <span className="member-avatar" aria-hidden="true">
    {source ? <img key={source} src={source} alt="" width="80" height="80" decoding="async"
      onError={() => setFailed((previous) => [...previous, source])} /> : <i className="bi bi-person-fill" />}
  </span>;
}
