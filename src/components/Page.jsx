import { useEffect } from 'react';

/** wraps a page: sets the document title, body data-page (for scoped CSS) and the optional dark theme */
export default function Page({ name, title, dark = false, noTuck = false, children }) {
  useEffect(() => {
    const prev = document.title;
    document.title = title ? `${title} · ময়মনসিংহ জিলা স্কুল অ্যালামনাই` : 'ময়মনসিংহ জিলা স্কুল অ্যালামনাই';
    document.body.dataset.page = name;
    document.body.classList.toggle('dark', dark);
    if (noTuck) document.body.dataset.noTuck = '1'; else delete document.body.dataset.noTuck;
    window.scrollTo(0, 0);
    return () => { document.title = prev; delete document.body.dataset.page; delete document.body.dataset.noTuck; document.body.classList.remove('dark'); };
  }, [name, title, dark, noTuck]);
  return <div className={'pg-' + name}>{children}</div>;
}
