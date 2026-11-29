export function ProfileAvatar({ name, photo, className = '', size, loading = 'lazy' }) {
  const initial = [...(name?.trim() ?? '')][0]?.toUpperCase() ?? 'A';
  return (
    <span
      className={`workspace-avatar ${className}`.trim()}
      aria-hidden="true"
      style={size ? { width: size, height: size } : undefined}
    >
      {photo ? <img src={photo} alt="" loading={loading} decoding="async" /> : initial}
    </span>
  );
}