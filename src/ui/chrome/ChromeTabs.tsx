const tabs = [
  { id: 'overland', label: 'Overland', href: '#/chrome/wastes' },
  { id: 'operators', label: 'Operators', href: '#/chrome' },
  { id: 'creation', label: 'Character creation', href: '#/chrome/new' },
] as const;

export function ChromeTabs(props: { current: (typeof tabs)[number]['id'] }) {
  return (
    <nav class="chrome-tabs" aria-label="Chrome Wastes">
      {tabs.map(({ id, label, href }) => (
        <a key={id} href={href} aria-current={props.current === id ? 'page' : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}
