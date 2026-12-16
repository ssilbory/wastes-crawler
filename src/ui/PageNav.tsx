import './pages.css';

/**
 * Prev, "3 of 7", and Next under a paged list or text. It keeps its height with one page, so that
 * showing it never changes how much fits. The end buttons stay focusable, so focus isn't dropped.
 */
export function PageNav(props: {
  label: string;
  page: number;
  count: number;
  onPage: (page: number) => void;
}) {
  const { page, count, onPage } = props;
  const turn = (to: number, name: string) => {
    const off = to < 0 || to >= count;
    return (
      <button type="button" aria-disabled={off} onClick={() => !off && onPage(to)}>
        {name}
      </button>
    );
  };
  return (
    <div
      class={count > 1 ? 'page-nav' : 'page-nav single'}
      role="group"
      aria-label={`${props.label} pages`}
    >
      {turn(page - 1, 'Prev')}
      <span aria-live="polite">
        {page + 1} of {count}
      </span>
      {turn(page + 1, 'Next')}
    </div>
  );
}
