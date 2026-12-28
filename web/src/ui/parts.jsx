// Small pieces every screen shares.
const ICONS = {
  check: 'M5 12.5 L10 17.5 L19 7',
  back: 'M19 12 H5 M11 6 L5 12 L11 18',
  next: 'M5 12 H19 M13 6 L19 12 L13 18',
  play: 'M8 5 L19 12 L8 19 Z',
  trash: 'M5 7 H19 M10 7 V4.5 H14 V7 M7 7 L8 20 H16 L17 7',
  update: 'M12 4 V15 M7 10.5 L12 15.5 L17 10.5 M5 20 H19',
  cross: 'M6 6 L18 18 M18 6 L6 18',
  camera: 'M4 8 H8 L9.5 5.5 H14.5 L16 8 H20 V19 H4 Z M12 10 A3.5 3.5 0 1 1 11.99 10',
  film: 'M4 5 H20 V19 H4 Z M10 9 L15 12 L10 15 Z',
  folder: 'M3.5 6 H9.5 L11.5 8.5 H20.5 V19 H3.5 Z',
  sound: 'M4 9.5 V14.5 H8 L13 19 V5 L8 9.5 Z M16.5 9 A4.5 4.5 0 0 1 16.5 15',
  stop: 'M7 7 H17 V17 H7 Z',
};
export const Icon = ({ name, size = 20 }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}><path d={ICONS[name]} /></svg>
);
export const Mark = () => <span className="mark">Elite<span>FIGHT</span></span>;
export const Button = ({ icon, look = 'main', children, className = '', ...rest }) => (
  <button type="button" className={`btn ${look} ${className}`} {...rest}>{icon && <Icon name={icon} size={18} />}<span>{children}</span></button>
);
// Chin and guard after a combo, each right or wrong.
export const Tags = ({ of }) => (of.length ? <span className="tags">{of.map(([right, text]) => <span key={text} className={right ? 'yes' : 'no'}><Icon name={right ? 'check' : 'cross'} size={16} />{text}</span>)}</span> : null);
export const Dot = ({ color, size = 12 }) => <span className="dot" style={{ width: size, height: size, background: color }} />;
export const Card = ({ children, className = '', ...rest }) => <section className={`card ${className}`} {...rest}>{children}</section>;
export const Bar = ({ value, color, height = 12 }) => <div className="bar" style={{ height }}><div style={{ width: `${Math.max(1, Math.min(100, value))}%`, height, background: color }} /></div>;
