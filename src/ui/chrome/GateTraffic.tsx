import './gate-traffic.css';

export function PumpSign() {
  return (
    <g transform="translate(283 20)">
      <path fill="#141a30" d="M-17 1V-9h34V1z M-13 0v2h-2V0z M13 0v2h2V0z" />
      <path fill="#964058" d="M-16-8h32v1h-32z" />
      <path fill="#afffee" d="M-13-6h6v6h-6z M-7-6h2v5h-2v-1h1v-3h-1z" />
      <path fill="#30425c" d="M-12-5h4v2h-4z" />
      {[0, 1, 2].map((n) => (
        <path
          class="pump-arrow"
          style={{ animationDelay: `${n * 0.3}s` }}
          fill="#ffd46b"
          transform={`translate(${n * 5} 0)`}
          d="M-2-6h3l3 3-3 3h-3l3-3z"
        />
      ))}
    </g>
  );
}

export function CargoTrolley() {
  return (
    <g transform="translate(205 55)">
      <g class="cargo-trolley">
        <path fill="#161832" opacity=".65" d="M-15 0h32v1h-32z" />
        <path fill="#ffeb9d" opacity=".23" d="M12-5h2l16 4h-18z" />
        <path fill="#16162c" d="M-13-6h15v-6h8v3h2v3h2v5h-27z M-10-2h5v2h-5z M6-2h5v2H6z" />
        <path fill="#c56244" d="M-12-5h15v-6h6v7h4v2h-10v-1h-15z" />
        <path fill="#799299" d="M-11-11h6v5h-6z M-4-9h5v3h-5z" />
        <path fill="#cbd4b3" d="M-11-11h6v1h-6z M-4-9h5v1h-5z M-12-5H2v1h-14z" />
        <path fill="#25405b" d="M4-10h5v5H4z" />
        <path fill="#8de4e6" d="M5-10h4v2H5z M8-8h1v2H8z" />
        <path fill="#ff584d" d="M-13-4h2v1h-2z" />
        <path fill="#ffefa0" d="M12-5h2v2h-2z M5-13h2v1H5z" />
        <path fill="#888392" d="M-9-2h3v1h-3z M7-2h3v1H7z" />
      </g>
    </g>
  );
}
